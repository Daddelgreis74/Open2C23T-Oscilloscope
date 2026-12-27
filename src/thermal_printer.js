'use strict';

const { execFile } = require('child_process');
const { SerialPort } = require('serialport');

const CMD_INIT = Buffer.from([0x1B, 0x40]); // ESC @
const CMD_ALIGN_CENTER = Buffer.from([0x1B, 0x61, 0x01]);

function setDensity(density = 1) {
  const val = density === 0 ? 12 : density === 1 ? 18 : 25;
  return Buffer.from([0x1B, 0x23, 0x4E, val]);
}

function feedPaper(lines = 8) {
  const safeCount = Math.max(1, Math.min(50, Math.round(Number(lines) || 8)));
  const buf = Buffer.alloc(3 + safeCount);
  buf[0] = 0x1B;
  buf[1] = 0x64;
  buf[2] = safeCount;
  buf.fill(0x0A, 3);
  return buf;
}

function encodeRgbaToEscPos(rgbaBytes, width, height, options = {}) {
  const density = options.density === undefined ? 1 : Number(options.density);
  const feedLines = options.feedLines === undefined ? 8 : Number(options.feedLines);
  const dither = options.dither === 'floyd-steinberg' ? 'floyd-steinberg' : 'threshold';

  const w = Math.max(1, Math.floor(Number(width) || 0));
  const h = Math.max(1, Math.floor(Number(height) || 0));
  const expectedLen = w * h * 4;
  if (!rgbaBytes || rgbaBytes.length < expectedLen) {
    throw new Error(`Invalid RGBA buffer length (expected ${expectedLen})`);
  }

  const gray = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const r = rgbaBytes[o];
    const g = rgbaBytes[o + 1];
    const b = rgbaBytes[o + 2];
    const a = rgbaBytes[o + 3];
    if (a < 255) {
      const af = a / 255;
      const cr = Math.round(r * af + 255 * (1 - af));
      const cg = Math.round(g * af + 255 * (1 - af));
      const cb = Math.round(b * af + 255 * (1 - af));
      gray[i] = ((cr * 38) + (cg * 75) + (cb * 15)) >> 7;
    } else {
      gray[i] = ((r * 38) + (g * 75) + (b * 15)) >> 7;
    }
  }

  const black = new Uint8Array(w * h);
  if (dither === 'floyd-steinberg') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const oldPx = gray[idx];
        const isBlack = oldPx < 128;
        black[idx] = isBlack ? 1 : 0;
        const newPx = isBlack ? 0 : 255;
        const err = oldPx - newPx;

        if (x + 1 < w) {
          gray[idx + 1] = Math.max(0, Math.min(255, gray[idx + 1] + Math.trunc((err * 7) / 16)));
        }
        if (y + 1 < h) {
          if (x - 1 >= 0) {
            gray[idx + w - 1] = Math.max(0, Math.min(255, gray[idx + w - 1] + Math.trunc((err * 3) / 16)));
          }
          gray[idx + w] = Math.max(0, Math.min(255, gray[idx + w] + Math.trunc((err * 5) / 16)));
          if (x + 1 < w) {
            gray[idx + w + 1] = Math.max(0, Math.min(255, gray[idx + w + 1] + Math.trunc((err * 1) / 16)));
          }
        }
      }
    }
  } else {
    for (let i = 0; i < w * h; i++) {
      black[i] = gray[i] < 128 ? 1 : 0;
    }
  }

  const widthBytes = Math.ceil(w / 8);
  const rasterHeader = Buffer.from([
    0x1D, 0x76, 0x30, 0x00,
    widthBytes & 0xFF, (widthBytes >> 8) & 0xFF,
    h & 0xFF, (h >> 8) & 0xFF
  ]);

  const rasterData = Buffer.alloc(widthBytes * h);
  for (let y = 0; y < h; y++) {
    for (let byteIdx = 0; byteIdx < widthBytes; byteIdx++) {
      const startX = byteIdx * 8;
      let val = 0;
      for (let bit = 0; bit < 8; bit++) {
        const px = startX + bit;
        if (px < w && black[y * w + px]) {
          val |= (1 << (7 - bit));
        }
      }
      rasterData[y * widthBytes + byteIdx] = val;
    }
  }

  // Only emit WalkPrint-specific ESC #N density command when explicitly overridden (0 = Light, 2 = Dark).
  // Density 1 (Universal Standard) emits 100% pure standard ESC/POS compatible with all brands.
  const parts = [];
  if (density === 0 || density === 2) {
    parts.push(setDensity(density));
  }
  parts.push(CMD_INIT, CMD_ALIGN_CENTER, rasterHeader, rasterData);
  if (feedLines > 0) parts.push(feedPaper(feedLines));
  return Buffer.concat(parts);
}

function parseRegBinaryUtf8(hexStr) {
  if (!hexStr || typeof hexStr !== 'string') return '';
  const clean = hexStr.replace(/[^0-9A-Fa-f]/g, '');
  if (clean.length < 2 || clean.length % 2 !== 0) return '';
  const buf = Buffer.from(clean, 'hex');
  const zeroIdx = buf.indexOf(0);
  const slice = zeroIdx >= 0 ? buf.subarray(0, zeroIdx) : buf;
  return slice.toString('utf8').trim();
}

function parseBtPortMac(pnpId) {
  const s = String(pnpId || '').toUpperCase();
  if (!s.includes('BTHENUM') || !s.includes('00001101')) return null;
  // Windows outgoing SPP format: ...&0&<12-hex-MAC>_C00000000
  const m = s.match(/&([0-9A-F]{12})_C[0-9A-F]+/);
  if (!m) return null;
  const mac = m[1];
  return { mac, incoming: mac === '000000000000' };
}

function parseBluetoothDevicesRegOutput(stdout) {
  const map = {};
  if (!stdout) return map;
  let currentMac = null;
  for (const rawLine of String(stdout).split(/\r?\n/)) {
    const line = rawLine.trim();
    const keyMatch = line.match(/\\Devices\\([0-9A-Fa-f]{12})\s*$/);
    if (keyMatch) {
      currentMac = keyMatch[1].toUpperCase();
      continue;
    }
    if (currentMac) {
      const valMatch = line.match(/^Name\s+REG_BINARY\s+([0-9A-Fa-f]+)\s*$/i);
      if (valMatch) {
        const decoded = parseRegBinaryUtf8(valMatch[1]);
        if (decoded) map[currentMac] = decoded;
      }
    }
  }
  return map;
}

function readWindowsBluetoothDeviceNames() {
  if (process.platform !== 'win32') return Promise.resolve({});
  return new Promise((resolve) => {
    execFile(
      'reg.exe',
      ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT\\Parameters\\Devices', '/s', '/v', 'Name'],
      { windowsHide: true, timeout: 4000 },
      (err, stdout) => {
        if (err) {
          resolve({});
          return;
        }
        resolve(parseBluetoothDevicesRegOutput(stdout));
      }
    );
  });
}

function filterPrinterPorts(ports, btNamesByMac = {}) {
  if (!Array.isArray(ports)) return [];
  const results = [];
  for (const p of ports) {
    if (!p || !p.path) continue;
    const vid = String(p.vendorId || '').toUpperCase();
    const pid = String(p.productId || '').toUpperCase();
    // Always exclude the FNIRSI 2C23T USB-CDC port
    if (vid === '2E3C' && pid === '5720') continue;

    const btInfo = parseBtPortMac(p.pnpId);
    // Hide useless Windows "Incoming" Bluetooth SPP dummy ports (000000000000 MAC)
    if (btInfo && btInfo.incoming) continue;

    let isBluetooth = false;
    let label = '';
    if (btInfo && !btInfo.incoming) {
      isBluetooth = true;
      const friendlyBtName = btNamesByMac[btInfo.mac];
      label = friendlyBtName
        ? `${p.path} — ${friendlyBtName} (Bluetooth)`
        : `${p.path} — Bluetooth SPP (${btInfo.mac})`;
    } else {
      const detail = String(p.friendlyName || p.manufacturer || p.pnpId || '').trim();
      label = detail && !detail.includes(p.path) ? `${p.path} — ${detail}` : (detail || p.path);
    }

    results.push({ path: String(p.path), label, isBluetooth });
  }

  return results.sort((a, b) => {
    if (a.isBluetooth !== b.isBluetooth) return a.isBluetooth ? -1 : 1;
    return a.path.localeCompare(b.path, undefined, { numeric: true });
  });
}

async function listPrinterPorts() {
  try {
    const [ports, btNames] = await Promise.all([
      SerialPort.list(),
      readWindowsBluetoothDeviceNames()
    ]);
    return { ok: true, ports: filterPrinterPorts(ports, btNames) };
  } catch (err) {
    return { ok: false, ports: [], error: err && err.message ? err.message : String(err) };
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendToSerialPrinter(portPath, payloadBuffer, options = {}) {
  if (!portPath || typeof portPath !== 'string') {
    return { ok: false, error: 'No serial port selected' };
  }
  const baudRate = Number(options.baudRate) || 9600;
  const chunkSize = Number(options.chunkSize) || 512;
  const chunkDelayMs = Number(options.chunkDelayMs) || 25;
  const data = Buffer.isBuffer(payloadBuffer) ? payloadBuffer : Buffer.from(payloadBuffer);

  let port = null;
  try {
    port = new SerialPort({ path: portPath, baudRate, autoOpen: false });
    await new Promise((resolve, reject) => {
      port.open((err) => (err ? reject(err) : resolve()));
    });

    for (let offset = 0; offset < data.length; offset += chunkSize) {
      const chunk = data.subarray(offset, Math.min(offset + chunkSize, data.length));
      await new Promise((resolve, reject) => {
        port.write(chunk, (err) => (err ? reject(err) : resolve()));
      });
      if (offset + chunkSize < data.length && chunkDelayMs > 0) {
        await sleep(chunkDelayMs);
      }
    }

    await new Promise((resolve, reject) => {
      port.drain((err) => (err ? reject(err) : resolve()));
    });
    await sleep(200);
    return { ok: true, bytes: data.length };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    if (port && port.isOpen) {
      await new Promise((resolve) => port.close(() => resolve()));
    }
  }
}

module.exports = {
  setDensity,
  feedPaper,
  encodeRgbaToEscPos,
  parseRegBinaryUtf8,
  parseBtPortMac,
  parseBluetoothDevicesRegOutput,
  filterPrinterPorts,
  listPrinterPorts,
  sendToSerialPrinter
};
