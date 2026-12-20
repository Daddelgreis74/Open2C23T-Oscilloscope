const test = require('node:test');
const assert = require('node:assert');
const {
  OPENSCOPE_RELEASES_API,
  NEOSCOPE_RELEASES_API,
  getReleaseApiUrl,
  pickOpenScopeAsset,
  normalizeFirmwareTag,
  isSameFirmwareVersion
} = require('../src/openscope_releases');

const SAMPLE_ASSETS = [
  {
    name: 'Open2C23T-Oscilloscope-Portable-1.5.0.exe',
    browser_download_url: 'https://example.com/portable.exe'
  },
  {
    name: 'SHA256SUMS.txt',
    browser_download_url: 'https://example.com/SHA256SUMS.txt'
  },
  {
    name: 'F2C23T-v2026.12.3-08008000.bin',
    browser_download_url: 'https://example.com/F2C23T-v2026.12.3-08008000.bin'
  },
  {
    name: 'F2C23T-v2026.12.3-HW4.0-08007000.bin',
    browser_download_url: 'https://example.com/F2C23T-v2026.12.3-HW4.0-08007000.bin'
  }
];

test('getReleaseApiUrl resolves neoscope and openscope channels cleanly', () => {
  assert.strictEqual(getReleaseApiUrl('neoscope'), NEOSCOPE_RELEASES_API);
  assert.ok(NEOSCOPE_RELEASES_API.includes('Daddelgreis74/Open2C23T-Oscilloscope'));
  assert.strictEqual(getReleaseApiUrl('openscope'), OPENSCOPE_RELEASES_API);
  assert.ok(OPENSCOPE_RELEASES_API.includes('rosenrot00/OpenScope-2C23T'));
  assert.strictEqual(getReleaseApiUrl('unknown'), NEOSCOPE_RELEASES_API);
});

test('pickOpenScopeAsset selects HW4.0 binary for HW4.0 targets', () => {
  const a1 = pickOpenScopeAsset(SAMPLE_ASSETS, 'HW4.0');
  assert.strictEqual(a1.name, 'F2C23T-v2026.12.3-HW4.0-08007000.bin');

  const a2 = pickOpenScopeAsset(SAMPLE_ASSETS, 'HW: V0.4 (Gowin GW1N-UV2 FPGA)');
  assert.strictEqual(a2.name, 'F2C23T-v2026.12.3-HW4.0-08007000.bin');
});

test('pickOpenScopeAsset selects <HW4.0 binary for legacy hardware', () => {
  const a1 = pickOpenScopeAsset(SAMPLE_ASSETS, '<HW4.0');
  assert.strictEqual(a1.name, 'F2C23T-v2026.12.3-08008000.bin');

  const a2 = pickOpenScopeAsset(SAMPLE_ASSETS, 'HW: <= V0.3 (AGM AG1KLP FPGA)');
  assert.strictEqual(a2.name, 'F2C23T-v2026.12.3-08008000.bin');
});

test('pickOpenScopeAsset returns null for unknown hardware or missing assets', () => {
  assert.strictEqual(pickOpenScopeAsset(SAMPLE_ASSETS, 'BootLoader Mode (ready to flash)'), null);
  assert.strictEqual(pickOpenScopeAsset(SAMPLE_ASSETS, null), null);
  assert.strictEqual(pickOpenScopeAsset([{ name: 'README.txt', browser_download_url: 'https://example.com/r' }], 'HW4.0'), null);
});

test('normalizeFirmwareTag and isSameFirmwareVersion detect matching installed versions', () => {
  assert.strictEqual(normalizeFirmwareTag('v1.9.1'), '1.9.1');
  assert.strictEqual(normalizeFirmwareTag('OpenScope v2026.12.10'), '2026.12.10');
  assert.strictEqual(normalizeFirmwareTag('F2C23T-v1.9.1-HW4.0-08007000.bin'), '1.9.1');
  assert.strictEqual(normalizeFirmwareTag(''), null);

  assert.strictEqual(isSameFirmwareVersion('v1.9.1', 'v1.9.1'), true);
  assert.strictEqual(isSameFirmwareVersion('OpenScope v1.9.1', 'F2C23T-v1.9.1-HW4.0-08007000.bin'), true);
  assert.strictEqual(isSameFirmwareVersion('v2026.12.10', '2026.12.10'), true);
  assert.strictEqual(isSameFirmwareVersion('v1.9.0', 'v1.9.1'), false);
  assert.strictEqual(isSameFirmwareVersion(null, 'v1.9.1'), false);
});
