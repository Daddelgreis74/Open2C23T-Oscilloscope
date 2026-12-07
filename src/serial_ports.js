const { execFile } = require('child_process');

const FNIRSI_2C23T_VID = '2E3C';
const FNIRSI_2C23T_PID = '5720';

function sortComPorts(ports) {
  const seen = new Set();
  for (const raw of ports || []) {
    const s = String(raw || '').trim().toUpperCase();
    if (/^COM\d+$/.test(s)) seen.add(s);
  }
  return [...seen].sort((a, b) => parseInt(a.slice(3), 10) - parseInt(b.slice(3), 10));
}

function parseSerialCommOutput(stdout) {
  const found = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = line.match(/REG_SZ\s+(COM\d+)\b/i);
    if (m) found.push(m[1].toUpperCase());
  }
  return sortComPorts(found);
}

function parseServiceEnumInstances(stdout) {
  const instances = [];
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const m = rawLine.match(/^\s*\d+\s+REG_SZ\s+(.+)$/i);
    if (m && m[1].trim()) {
      instances.push(m[1].trim());
    }
  }
  return [...new Set(instances)];
}

function is2c23tInstanceId(instanceId) {
  const s = String(instanceId || '').toUpperCase();
  return s.includes(`VID_${FNIRSI_2C23T_VID}`) && s.includes(`PID_${FNIRSI_2C23T_PID}`);
}

function parseUsbEnumKeys(stdout) {
  const keys = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\/i.test(trimmed) && is2c23tInstanceId(trimmed)) {
      keys.push(trimmed);
    }
  }
  return [...new Set(keys)];
}

function parsePortNamesFromReg(stdout) {
  const found = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = line.match(/PortName\s+REG_SZ\s+(COM\d+)\b/i);
    if (m) found.push(m[1].toUpperCase());
  }
  return sortComPorts(found);
}

function normalizePreferredPort(port) {
  const s = String(port || '').trim().toUpperCase();
  if (!s || s === 'AUTO') return 'AUTO';
  if (/^COM\d+$/.test(s)) return s;
  return 'AUTO';
}

function pickTargetPort({ activePorts, vidPorts, preferredPort = 'AUTO' }) {
  const pref = normalizePreferredPort(preferredPort);
  if (pref !== 'AUTO') {
    if (Array.isArray(activePorts)) {
      return activePorts.includes(pref) ? pref : null;
    }
    return pref;
  }
  if (!Array.isArray(activePorts) || activePorts.length === 0) return null;
  const activeSet = new Set(activePorts);
  for (const port of sortComPorts(vidPorts)) {
    if (activeSet.has(port)) return port;
  }
  return null;
}

function execReg(args, timeout = 3000) {
  return new Promise((resolve) => {
    execFile(
      'reg.exe',
      args,
      { timeout, encoding: 'utf8', windowsHide: true },
      (err, stdout) => {
        if (err) {
          return resolve({ ok: false, stdout: stdout || '', code: err.code || 1 });
        }
        resolve({ ok: true, stdout: stdout || '', code: 0 });
      }
    );
  });
}

async function listActivePortsFromRegistry() {
  const res = await execReg(['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM']);
  if (!res.ok && res.code === 'ENOENT') return null;
  if (!res.ok) return [];
  return parseSerialCommOutput(res.stdout);
}

async function list2c23tPortsFromRegistry() {
  const enumRes = await execReg(['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\usbser\\Enum']);
  if (!enumRes.ok) return [];
  const instances = parseServiceEnumInstances(enumRes.stdout).filter(is2c23tInstanceId);
  if (instances.length === 0) return [];
  const subResults = await Promise.all(
    instances.map((inst) => execReg(['query', `HKLM\\SYSTEM\\CurrentControlSet\\Enum\\${inst}\\Device Parameters`, '/v', 'PortName']))
  );
  const found = [];
  for (const sub of subResults) {
    if (sub.ok) found.push(...parsePortNamesFromReg(sub.stdout));
  }
  return sortComPorts(found);
}

function listPortsViaPowerShell(timeout = 10000) {
  const psScript = [
    '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
    '$active = @()',
    '$vid = @()',
    'try {',
    '  Get-PnpDevice -Class Ports -Status OK -ErrorAction Stop | ForEach-Object {',
    "    if ($_.FriendlyName -match '\\((COM\\d+)\\)') {",
    '      $p = $matches[1].ToUpper()',
    '      $active += $p',
    "      if ($_.InstanceId -match 'VID_2E3C' -and $_.InstanceId -match 'PID_5720') { $vid += $p }",
    '    }',
    '  }',
    '} catch {}',
    'if ($active.Count -eq 0) {',
    '  try {',
    '    Get-CimInstance Win32_SerialPort -ErrorAction SilentlyContinue | ForEach-Object {',
    '      if ($_.DeviceID) {',
    '        $p = $_.DeviceID.ToUpper()',
    '        $active += $p',
    "        if ($_.PNPDeviceID -match 'VID_2E3C' -and $_.PNPDeviceID -match 'PID_5720') { $vid += $p }",
    '      }',
    '    }',
    '  } catch {}',
    '}',
    '[PSCustomObject]@{ activePorts = ($active | Select-Object -Unique); vidPorts = ($vid | Select-Object -Unique) } | ConvertTo-Json -Compress'
  ].join('; ');

  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout, encoding: 'utf8', windowsHide: true },
      (err, stdout) => {
        if (err || !stdout || !stdout.trim()) {
          return resolve({ activePorts: [], vidPorts: [] });
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          const toArr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
          resolve({
            activePorts: sortComPorts(toArr(parsed.activePorts)),
            vidPorts: sortComPorts(toArr(parsed.vidPorts))
          });
        } catch (e) {
          resolve({ activePorts: [], vidPorts: [] });
        }
      }
    );
  });
}

async function listAllAvailablePorts() {
  const [regActive, regVid] = await Promise.all([
    listActivePortsFromRegistry(),
    list2c23tPortsFromRegistry()
  ]);

  let activePorts = Array.isArray(regActive) ? regActive : [];
  let vidPorts = Array.isArray(regVid) ? regVid : [];

  if (
    regActive === null ||
    (activePorts.length > 0 && !pickTargetPort({ activePorts, vidPorts, preferredPort: 'AUTO' }))
  ) {
    const ps = await listPortsViaPowerShell(10000);
    activePorts = sortComPorts([...activePorts, ...ps.activePorts]);
    vidPorts = sortComPorts([...vidPorts, ...ps.vidPorts]);
  }

  const vidSet = new Set(vidPorts);
  return {
    ports: activePorts.map((port) => ({
      port,
      is2c23t: vidSet.has(port)
    })),
    autoPort: pickTargetPort({ activePorts, vidPorts, preferredPort: 'AUTO' })
  };
}

async function detectTargetPort(preferredPort = 'AUTO') {
  const pref = normalizePreferredPort(preferredPort);
  const regActive = await listActivePortsFromRegistry();

  if (pref !== 'AUTO') {
    if (Array.isArray(regActive)) {
      if (regActive.includes(pref)) return pref;
      return null;
    }
    return pref;
  }

  if (Array.isArray(regActive) && regActive.length === 0) {
    return null;
  }

  const regVid = await list2c23tPortsFromRegistry();
  const fastPick = pickTargetPort({ activePorts: regActive, vidPorts: regVid, preferredPort: 'AUTO' });
  if (fastPick) return fastPick;

  const ps = await listPortsViaPowerShell(10000);
  return pickTargetPort({
    activePorts: ps.activePorts,
    vidPorts: ps.vidPorts,
    preferredPort: 'AUTO'
  });
}

module.exports = {
  FNIRSI_2C23T_VID,
  FNIRSI_2C23T_PID,
  sortComPorts,
  parseSerialCommOutput,
  parseServiceEnumInstances,
  is2c23tInstanceId,
  parseUsbEnumKeys,
  parsePortNamesFromReg,
  normalizePreferredPort,
  pickTargetPort,
  listAllAvailablePorts,
  detectTargetPort
};
