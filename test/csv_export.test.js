//
//  csv_export.test.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-14.
//


'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  exportCsv,
  createCsvSaveHandler
} = require('../src/csv_export');

test('CSV export handles cancellation', async () => {
  const result = await exportCsv({
    filePath: null,
    content: 'time,value\n0,1',
    mountPoint: null,
    platform: 'darwin'
  });

  assert.deepEqual(result, { success: false });
});

test('CSV export writes to a verified local directory', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-csv-'));

  try {
    const volume = path.join(root, 'FNIRSI');
    const local = path.join(root, 'Documents');

    fs.mkdirSync(volume);
    fs.mkdirSync(local);

    const filePath = path.join(local, 'measurements.csv');
    const content = 'time,value\n0,1\n1,2';

    const result = await exportCsv({
      filePath,
      content,
      mountPoint: volume,
      platform: 'darwin'
    });

    assert.equal(result.success, true);
    assert.equal(fs.readFileSync(filePath, 'utf8'), content);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CSV export works locally without a connected FNIRSI', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-offline-'));

  try {
    const filePath = path.join(root, 'offline.csv');

    const result = await exportCsv({
      filePath,
      content: 'value\n42',
      mountPoint: null,
      platform: 'darwin'
    });

    assert.equal(result.success, true);
    assert.equal(fs.readFileSync(filePath, 'utf8'), 'value\n42');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CSV export refuses protected FNIRSI storage', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-protected-'));

  try {
    const volume = path.join(root, 'FNIRSI');
    fs.mkdirSync(volume);

    const filePath = path.join(volume, 'test.csv');

    const result = await exportCsv({
      filePath,
      content: 'test',
      mountPoint: volume,
      platform: 'darwin'
    });

    assert.equal(result.success, false);
    assert.match(result.error, /PROTECTED/);
    assert.equal(fs.existsSync(filePath), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CSV export refuses unverifiable destinations', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-unverified-'));

  try {
    const filePath = path.join(root, 'Missing', 'test.csv');

    const result = await exportCsv({
      filePath,
      content: 'test',
      mountPoint: null,
      platform: 'darwin'
    });

    assert.equal(result.success, false);
    assert.match(result.error, /UNVERIFIED/);
    assert.equal(fs.existsSync(filePath), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CSV handler returns cancellation without scanning devices', async () => {
  let scans = 0;

  const handler = createCsvSaveHandler({
    showSaveDialog: async () => ({ canceled: true }),
    scanDrives: async () => {
      scans++;
      return { connected: false };
    },
    translate: key => key,
    platform: 'darwin'
  });

  const result = await handler(null, {
    defaultName: 'test.csv',
    content: 'value\n42'
  });

  assert.deepEqual(result, { success: false });
  assert.equal(scans, 0);
});

test('CSV handler refreshes device status before exporting', async () => {
  const calls = [];

  const handler = createCsvSaveHandler({
    showSaveDialog: async () => {
      calls.push('dialog');
      return {
        canceled: false,
        filePath: '/tmp/test.csv'
      };
    },
    scanDrives: async () => {
      calls.push('scan');
      return {
        connected: true,
        driveLetter: '/Volumes/FNIRSI'
      };
    },
    translate: key => key,
    platform: 'darwin',
    exportFunction: async options => {
      calls.push('export');
      assert.equal(options.mountPoint, '/Volumes/FNIRSI');
      assert.equal(options.platform, 'darwin');
      return { success: true };
    }
  });

  const result = await handler(null, {
    defaultName: 'test.csv',
    content: 'value\n42'
  });

  assert.deepEqual(calls, ['dialog', 'scan', 'export']);
  assert.equal(result.success, true);
});

test('CSV handler passes null mount point when disconnected', async () => {
  const handler = createCsvSaveHandler({
    showSaveDialog: async () => ({
      canceled: false,
      filePath: '/tmp/test.csv'
    }),
    scanDrives: async () => ({
      connected: false,
      driveLetter: null
    }),
    translate: key => key,
    platform: 'darwin',
    exportFunction: async options => {
      assert.equal(options.mountPoint, null);
      return { success: true };
    }
  });

  const result = await handler(null, {
    content: 'value\n42'
  });

  assert.equal(result.success, true);
});
