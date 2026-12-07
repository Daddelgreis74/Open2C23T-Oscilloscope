const { execFile } = require('child_process');

const FNIRSI_2C23T_VID = '2E3C';
const FNIRSI_2C23T_PID = '5720';
const WIFI_BRIDGE_UDP_PORT = 23230;
const WIFI_BRIDGE_TCP_PORT = 2323;
const WIFI_BEACON_PREFIX = 'FNIRSI-2C23T-BRIDGE';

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

function parseBluetoothPortsFromSerialComm(stdout) {
  const found = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    if (!/bthmodem|bluetooth/i.test(line)) continue;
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

function parseTcpTarget(port) {
  const m = /^TCP:(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/i.exec(String(port || '').trim());
  if (!m) return null;
  const octets = m[1].split('.').map((n) => parseInt(n, 10));
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
  const tcpPort = parseInt(m[2], 10);
  if (Number.isNaN(tcpPort) || tcpPort < 1 || tcpPort > 65535) return null;
  const host = octets.join('.');
  return { host, tcpPort, target: `TCP:${host}:${tcpPort}` };
}

function parseWifiBridgeBeacon(raw) {
  const parts = String(raw || '').trim().split(',');
  if (parts.length < 3 || parts[0] !== WIFI_BEACON_PREFIX) return null;
  const portNum = parseInt(parts[2], 10);
  const tcp = parseTcpTarget(`TCP:${parts[1].trim()}:${portNum}`);
  if (!tcp) return null;
  const label = parts.slice(3).join(',').trim() || tcp.host;
  return {
    port: tcp.target,
    host: tcp.host,
    tcpPort: tcp.tcpPort,
    label,
    isWifiBridge: true
  };
}

function normalizePreferredPort(port) {
  const raw = String(port || '').trim();
  const s = raw.toUpperCase();
  if (!s || s === 'AUTO') return 'AUTO';
  if (/^COM\d+$/.test(s)) return s;
  const tcp = parseTcpTarget(raw);
  if (tcp) return tcp.target;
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

async function listSerialCommInfoFromRegistry() {
  const res = await execReg(['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM']);
  if (!res.ok && res.code === 'ENOENT') return null;
  if (!res.ok) return { activePorts: [], btPorts: [] };
  return {
    activePorts: parseSerialCommOutput(res.stdout),
    btPorts: parseBluetoothPortsFromSerialComm(res.stdout)
  };
}

async function listActivePortsFromRegistry() {
  const info = await listSerialCommInfoFromRegistry();
  return info ? info.activePorts : null;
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
    '$bt = @()',
    'try {',
    '  Get-PnpDevice -Class Ports -Status OK -ErrorAction Stop | ForEach-Object {',
    "    if ($_.FriendlyName -match '\\((COM\\d+)\\)') {",
    '      $p = $matches[1].ToUpper()',
    '      $active += $p',
    "      if ($_.InstanceId -match 'VID_2E3C' -and $_.InstanceId -match 'PID_5720') { $vid += $p }",
    "      elseif ($_.FriendlyName -match 'Bluetooth' -or $_.InstanceId -match 'BTHENUM') { $bt += $p }",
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
    "        elseif ($_.Name -match 'Bluetooth' -or $_.PNPDeviceID -match 'BTHENUM') { $bt += $p }",
    '      }',
    '    }',
    '  } catch {}',
    '}',
    '[PSCustomObject]@{ activePorts = ($active | Select-Object -Unique); vidPorts = ($vid | Select-Object -Unique); btPorts = ($bt | Select-Object -Unique) } | ConvertTo-Json -Compress'
  ].join('; ');

  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout, encoding: 'utf8', windowsHide: true },
      (err, stdout) => {
        if (err || !stdout || !stdout.trim()) {
          return resolve({ activePorts: [], vidPorts: [], btPorts: [] });
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          const toArr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
          resolve({
            activePorts: sortComPorts(toArr(parsed.activePorts)),
            vidPorts: sortComPorts(toArr(parsed.vidPorts)),
            btPorts: sortComPorts(toArr(parsed.btPorts))
          });
        } catch (e) {
          resolve({ activePorts: [], vidPorts: [], btPorts: [] });
        }
      }
    );
  });
}

async function listAllAvailablePorts() {
  const [commInfo, regVid] = await Promise.all([
    listSerialCommInfoFromRegistry(),
    list2c23tPortsFromRegistry()
  ]);

  let activePorts = commInfo && Array.isArray(commInfo.activePorts) ? commInfo.activePorts : [];
  let btPorts = commInfo && Array.isArray(commInfo.btPorts) ? commInfo.btPorts : [];
  let vidPorts = Array.isArray(regVid) ? regVid : [];

  if (
    commInfo === null ||
    (activePorts.length > 0 && !pickTargetPort({ activePorts, vidPorts, preferredPort: 'AUTO' }))
  ) {
    const ps = await listPortsViaPowerShell(10000);
    activePorts = sortComPorts([...activePorts, ...ps.activePorts]);
    vidPorts = sortComPorts([...vidPorts, ...ps.vidPorts]);
    btPorts = sortComPorts([...btPorts, ...(ps.btPorts || [])]);
  }

  const vidSet = new Set(vidPorts);
  const btSet = new Set(btPorts);
  return {
    ports: activePorts.map((port) => ({
      port,
      is2c23t: vidSet.has(port),
      isBluetooth: !vidSet.has(port) && btSet.has(port)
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
  WIFI_BRIDGE_UDP_PORT,
  WIFI_BRIDGE_TCP_PORT,
  WIFI_BEACON_PREFIX,
  sortComPorts,
  parseSerialCommOutput,
  parseBluetoothPortsFromSerialComm,
  parseServiceEnumInstances,
  is2c23tInstanceId,
  parseUsbEnumKeys,
  parsePortNamesFromReg,
  parseTcpTarget,
  parseWifiBridgeBeacon,
  normalizePreferredPort,
  pickTargetPort,
  listAllAvailablePorts,
  detectTargetPort
};
