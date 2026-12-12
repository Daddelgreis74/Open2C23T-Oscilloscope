const { SerialPort } = require('serialport');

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

function sortPortNames(ports) {
  const seen = new Set();
  for (const raw of ports || []) {
    const port = String(raw || '').trim();
    if (port) seen.add(port);
  }
  return [...seen].sort((a, b) => {
    const aCom = /^COM(\d+)$/i.exec(a);
    const bCom = /^COM(\d+)$/i.exec(b);
    if (aCom && bCom) return Number(aCom[1]) - Number(bCom[1]);
    if (aCom) return -1;
    if (bCom) return 1;
    return a.localeCompare(b);
  });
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

function normalizePreferredPort(port, platform = process.platform) {
  const raw = String(port || '').trim();
  if (!raw || raw.toUpperCase() === 'AUTO') return 'AUTO';
  if (/^COM\d+$/i.test(raw)) return raw.toUpperCase();
  if (platform !== 'win32' && /^\/dev\/(tty|cu\.|rfcomm)/.test(raw) && !/[\0\r\n]/.test(raw)) {
    return raw;
  }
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
  for (const port of sortPortNames(vidPorts)) {
    if (activeSet.has(port)) return port;
  }
  return null;
}

function normalizeUsbId(value) {
  return String(value || '').replace(/^0x/i, '').padStart(4, '0').toUpperCase();
}

function is2c23tPortInfo(info) {
  if (!info) return false;
  if (
    normalizeUsbId(info.vendorId) === FNIRSI_2C23T_VID &&
    normalizeUsbId(info.productId) === FNIRSI_2C23T_PID
  ) {
    return true;
  }
  const identity = `${info.pnpId || ''} ${info.manufacturer || ''} ${info.product || ''}`;
  return /(?:VID_?2E3C.*PID_?5720|2E3C[\s:]+5720|F2C23T.*FNIRSI|FNIRSI.*F2C23T)/i.test(identity);
}

function parseSerialPortList(portList) {
  const activePorts = [];
  const vidPorts = [];

  for (const info of portList || []) {
    const port = String(info && info.path || '').trim();
    if (!port) continue;
    activePorts.push(port);
    if (is2c23tPortInfo(info)) vidPorts.push(port);
  }

  return {
    activePorts: sortPortNames(activePorts),
    vidPorts: sortPortNames(vidPorts)
  };
}

function toAvailablePortResult(portList) {
  const { activePorts, vidPorts } = parseSerialPortList(portList);
  const vidSet = new Set(vidPorts);
  return {
    ports: activePorts.map((port) => ({
      port,
      is2c23t: vidSet.has(port)
    })),
    autoPort: pickTargetPort({ activePorts, vidPorts, preferredPort: 'AUTO' })
  };
}

async function listAllAvailablePorts(listPorts = () => SerialPort.list()) {
  return toAvailablePortResult(await listPorts());
}

async function detectTargetPort(preferredPort = 'AUTO', listPorts = () => SerialPort.list()) {
  const pref = normalizePreferredPort(preferredPort);
  const parsed = parseSerialPortList(await listPorts());
  return pickTargetPort({
    ...parsed,
    preferredPort: pref
  });
}

module.exports = {
  FNIRSI_2C23T_VID,
  FNIRSI_2C23T_PID,
  sortComPorts,
  sortPortNames,
  parseSerialCommOutput,
  parseServiceEnumInstances,
  is2c23tInstanceId,
  parseUsbEnumKeys,
  parsePortNamesFromReg,
  is2c23tPortInfo,
  parseSerialPortList,
  toAvailablePortResult,
  normalizePreferredPort,
  pickTargetPort,
  listAllAvailablePorts,
  detectTargetPort
};
