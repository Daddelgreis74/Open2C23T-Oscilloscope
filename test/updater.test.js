const test = require('node:test');
const assert = require('node:assert/strict');
const { compareSemver, pickAsset, buildAppUpdateSpawnArgs } = require('../src/updater');

test('compareSemver compares major, minor, patch versions', () => {
  assert.equal(compareSemver('v1.2.0', '1.1.0'), 1);
  assert.equal(compareSemver('1.1.1', 'v1.1.0'), 1);
  assert.equal(compareSemver('1.1.0', '1.1.0'), 0);
  assert.equal(compareSemver('1.0.9', '1.1.0'), -1);
  assert.equal(compareSemver('v2.0.0', '1.99.99'), 1);
});

test('pickAsset selects Portable or Setup exe appropriately', () => {
  const assets = [
    { name: 'Open2C23T-Oscilloscope-Portable-1.5.0.exe', browser_download_url: 'https://example.com/portable.exe' },
    { name: 'Open2C23T-Oscilloscope.Setup.1.5.0.exe', browser_download_url: 'https://example.com/setup.exe' }
  ];
  assert.equal(pickAsset(assets, true).name, 'Open2C23T-Oscilloscope-Portable-1.5.0.exe');
  assert.equal(pickAsset(assets, false).name, 'Open2C23T-Oscilloscope.Setup.1.5.0.exe');
  assert.equal(pickAsset([], false), null);
});

test('buildAppUpdateSpawnArgs passes silent flags for NSIS and none for portable', () => {
  assert.deepEqual(buildAppUpdateSpawnArgs(false), ['--updated', '/S', '--force-run']);
  assert.deepEqual(buildAppUpdateSpawnArgs(true), []);
});
