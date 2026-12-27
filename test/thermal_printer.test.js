'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  setDensity,
  feedPaper,
  encodeRgbaToEscPos,
  filterPrinterPorts
} = require('../src/thermal_printer');

test('setDensity produces WalkPrint ESC #N header bytes', () => {
  assert.deepEqual([...setDensity(0)], [0x1B, 0x23, 0x4E, 12]);
  assert.deepEqual([...setDensity(1)], [0x1B, 0x23, 0x4E, 18]);
  assert.deepEqual([...setDensity(2)], [0x1B, 0x23, 0x4E, 25]);
});

test('feedPaper outputs ESC d n followed by literal LF bytes', () => {
  assert.deepEqual([...feedPaper(4)], [0x1B, 0x64, 4, 0x0A, 0x0A, 0x0A, 0x0A]);
});

test('encodeRgbaToEscPos packs 8x2 monochrome pixels MSB first with threshold', () => {
  const rgba = Buffer.alloc(8 * 2 * 4, 255); // all white
  // Row 0: black at x=0,2,4,6 -> 0xAA
  for (const x of [0, 2, 4, 6]) {
    const o = x * 4;
    rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 255;
  }
  // Row 1: black at x=0,1,2,3 -> 0xF0
  for (const x of [0, 1, 2, 3]) {
    const o = (8 + x) * 4;
    rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 255;
  }

  const out = encodeRgbaToEscPos(rgba, 8, 2, { density: 1, feedLines: 0, dither: 'threshold' });
  // density(4) + init(2) + align(3) + GS v 0 header(8) + raster(2) = 19
  assert.equal(out.length, 19);
  assert.deepEqual([...out.subarray(0, 4)], [0x1B, 0x23, 0x4E, 18]);
  assert.deepEqual([...out.subarray(9, 17)], [0x1D, 0x76, 0x30, 0x00, 1, 0, 2, 0]);
  assert.equal(out[17], 0xAA);
  assert.equal(out[18], 0xF0);
});

test('encodeRgbaToEscPos supports floyd-steinberg dithering on mid-gray input', () => {
  const rgba = Buffer.alloc(8 * 4 * 4);
  for (let i = 0; i < 8 * 4; i++) {
    const o = i * 4;
    rgba[o] = 128; rgba[o + 1] = 128; rgba[o + 2] = 128; rgba[o + 3] = 255;
  }
  const out = encodeRgbaToEscPos(rgba, 8, 4, { density: 2, feedLines: 2, dither: 'floyd-steinberg' });
  const raster = out.subarray(17, 21);
  // Should produce a mix of black and white dots (not all 0x00 or all 0xFF)
  assert.ok(raster.some((b) => b !== 0 && b !== 0xFF) || new Set([...raster]).size > 1);
  // Tail is feedPaper(2)
  assert.deepEqual([...out.subarray(out.length - 5)], [0x1B, 0x64, 2, 0x0A, 0x0A]);
});

test('filterPrinterPorts excludes FNIRSI 2C23T and sorts numerically', () => {
  const ports = filterPrinterPorts([
    { path: 'COM14', friendlyName: 'Standardmäßige Seriell-über-Bluetooth-Verbindung (COM14)' },
    { path: 'COM4', vendorId: '2e3c', productId: '5720', friendlyName: 'USB Serial Device' },
    { path: 'COM3', manufacturer: 'Generic' }
  ]);
  assert.equal(ports.length, 2);
  assert.equal(ports[0].path, 'COM3');
  assert.equal(ports[1].path, 'COM14');
  assert.match(ports[1].label, /COM14/);
});
