//
//  macos_drives.test.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-13.
//


'use strict';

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

test('listMacDrives handles a missing discovery helper', () => {
  const result = listMacDrives('/nonexistent/fnirsi-discovery');

  assert.deepEqual(result, []);
});
