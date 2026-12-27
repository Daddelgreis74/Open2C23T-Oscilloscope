'use strict';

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
    // Composite transparent pixels over white thermal paper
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

  const parts = [setDensity(density), CMD_INIT, CMD_ALIGN_CENTER, rasterHeader, rasterData];
  if (feedLines > 0) parts.push(feedPaper(feedLines));
  return Buffer.concat(parts);
}

function filterPrinterPorts(ports) {
  if (!Array.isArray(ports)) return [];
  return ports
    .filter((p) => {
      if (!p || !p.path) return false;
      const vid = String(p.vendorId || '').toUpperCase();
      const pid = String(p.productId || '').toUpperCase();
      if (vid === '2E3C' && pid === '5720') return false;
      return true;
    })
    .map((p) => {
      const detail = String(p.friendlyName || p.manufacturer || p.pnpId || '').trim();
      const label = detail && !detail.includes(p.path) ? `${p.path} — ${detail}` : (detail || p.path);
      return { path: String(p.path), label };
    })
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}

async function listPrinterPorts() {
  try {
    const ports = await SerialPort.list();
    return { ok: true, ports: filterPrinterPorts(ports) };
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
  filterPrinterPorts,
  listPrinterPorts,
  sendToSerialPrinter
};
