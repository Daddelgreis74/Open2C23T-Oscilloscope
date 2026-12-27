'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  setDensity,
  feedPaper,
  encodeRgbaToEscPos,
  parseRegBinaryUtf8,
  parseBtPortMac,
  parseBluetoothDevicesRegOutput,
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

test('encodeRgbaToEscPos emits pure universal ESC/POS for standard density (1)', () => {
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
  // init(2) + align(3) + GS v 0 header(8) + raster(2) = 15 (no vendor ESC #N bytes!)
  assert.equal(out.length, 15);
  assert.deepEqual([...out.subarray(0, 2)], [0x1B, 0x40]);
  assert.deepEqual([...out.subarray(5, 13)], [0x1D, 0x76, 0x30, 0x00, 1, 0, 2, 0]);
  assert.equal(out[13], 0xAA);
  assert.equal(out[14], 0xF0);
});

test('encodeRgbaToEscPos prepends ESC #N only for non-standard density (0 or 2)', () => {
  const rgba = Buffer.alloc(8 * 2 * 4, 255);
  const out = encodeRgbaToEscPos(rgba, 8, 2, { density: 2, feedLines: 2, dither: 'floyd-steinberg' });
  assert.deepEqual([...out.subarray(0, 4)], [0x1B, 0x23, 0x4E, 25]);
  assert.deepEqual([...out.subarray(out.length - 5)], [0x1B, 0x64, 2, 0x0A, 0x0A]);
});

test('parseRegBinaryUtf8 and parseBluetoothDevicesRegOutput decode Windows BT names', () => {
  // "YHK-MBP-32\0" in hex
  assert.equal(parseRegBinaryUtf8('59484B2D4D42502D333200'), 'YHK-MBP-32');
  const regOut = [
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT\\Parameters\\Devices\\a1b2c3d4e5f6',
    '    Name    REG_BINARY    59484B2D4D42502D333200'
  ].join('\r\n');
  assert.deepEqual(parseBluetoothDevicesRegOutput(regOut), { A1B2C3D4E5F6: 'YHK-MBP-32' });
});

test('parseBtPortMac distinguishes outgoing BT SPP from incoming dummy port', () => {
  const outgoing = parseBtPortMac('BTHENUM\\{00001101-0000-1000-8000-00805F9B34FB}_LOCALMFG&0000\\7&1234&0&A1B2C3D4E5F6_C00000000');
  assert.deepEqual(outgoing, { mac: 'A1B2C3D4E5F6', incoming: false });
  const incoming = parseBtPortMac('BTHENUM\\{00001101-0000-1000-8000-00805F9B34FB}_LOCALMFG&0000\\7&1234&0&000000000000_C00000000');
  assert.deepEqual(incoming, { mac: '000000000000', incoming: true });
  assert.equal(parseBtPortMac('USB\\VID_2E3C&PID_5720\\1234'), null);
});

test('filterPrinterPorts hides incoming BT & 2C23T ports and resolves real BT names', () => {
  const ports = filterPrinterPorts([
    { path: 'COM15', pnpId: 'BTHENUM\\{00001101-0000-1000-8000-00805F9B34FB}_LOCALMFG&0000\\7&1234&0&000000000000_C00000000' },
    { path: 'COM14', pnpId: 'BTHENUM\\{00001101-0000-1000-8000-00805F9B34FB}_LOCALMFG&0000\\7&1234&0&A1B2C3D4E5F6_C00000000' },
    { path: 'COM4', vendorId: '2e3c', productId: '5720', friendlyName: 'USB Serial Device' },
    { path: 'COM3', manufacturer: 'Generic' }
  ], { A1B2C3D4E5F6: 'YHK-MBP-32' });
  assert.equal(ports.length, 2);
  assert.equal(ports[0].path, 'COM14');
  assert.equal(ports[0].label, 'COM14 — YHK-MBP-32 (Bluetooth)');
  assert.equal(ports[0].isBluetooth, true);
  assert.equal(ports[1].path, 'COM3');
  assert.equal(ports[1].isBluetooth, false);
});
