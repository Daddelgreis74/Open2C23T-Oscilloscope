//
//  macos_drives.test.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-13.
//


'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  findFnirsiDisks,
  resolveMountPoint,
  listMacDrives
} = require('../src/macos_drives');

test('findFnirsiDisks identifies a disk beneath the FNIRSI USB device', () => {
  const registry = {
    IORegistryEntryName: 'Root',
    IORegistryEntryChildren: [
      {
        IORegistryEntryName: 'AT32 Mass Storage',
        idVendor: 11836,
        idProduct: 22304,
        IORegistryEntryChildren: [
          {
            IORegistryEntryName: 'Mass Storage Interface',
            IORegistryEntryChildren: [
              {
                IORegistryEntryName: 'AT32 Disk0 Media',
                'BSD Name': 'disk4'
              }
            ]
          }
        ]
      }
    ]
  };

  assert.deepEqual(findFnirsiDisks(registry), ['disk4']);
});

test('findFnirsiDisks ignores unrelated USB storage', () => {
  const registry = {
    IORegistryEntryChildren: [
      {
        idVendor: 0x1234,
        idProduct: 0x5678,
        IORegistryEntryChildren: [
          { 'BSD Name': 'disk5' }
        ]
      }
    ]
  };

  assert.deepEqual(findFnirsiDisks(registry), []);
});

test('listMacDrives handles a missing discovery helper', async () => {
  const result = await listMacDrives('/nonexistent/fnirsi-discovery');

  assert.deepEqual(result, []);
});

test('listMacDrives handles malformed helper JSON', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-helper-'));

  try {
    const helper = path.join(dir, 'helper');
    fs.writeFileSync(helper, '#!/bin/sh\nprintf "not-json"\n');
    fs.chmodSync(helper, 0o755);

    const result = await listMacDrives(helper);
    assert.deepEqual(result, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('listMacDrives handles unsuccessful helper execution', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-helper-'));

  try {
    const helper = path.join(dir, 'helper');
    fs.writeFileSync(helper, '#!/bin/sh\nexit 1\n');
    fs.chmodSync(helper, 0o755);

    const result = await listMacDrives(helper);
    assert.deepEqual(result, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('listMacDrives handles an empty disk list', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-empty-'));

  try {
    const helper = path.join(dir, 'helper');

    fs.writeFileSync(
      helper,
      '#!/bin/sh\nprintf \'{"disks":[]}\'\n'
    );

    fs.chmodSync(helper, 0o755);

    const result = await listMacDrives(helper);

    assert.deepEqual(result, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('listMacDrives handles a helper timeout', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-timeout-'));

  try {
    const helper = path.join(dir, 'helper');

    fs.writeFileSync(
      helper,
      '#!/bin/sh\nexec sleep 5\n'
    );

    fs.chmodSync(helper, 0o755);

    const start = Date.now();
    const result = await listMacDrives(helper, 100);

    assert.deepEqual(result, []);
    assert.ok(Date.now() - start < 3000, 'helper timeout took too long');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
