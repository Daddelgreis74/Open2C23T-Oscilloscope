//
//  macos_drives.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-13.
//


'use strict';

const path = require('node:path');
const FNIRSI_VID = 0x2E3C;
const FNIRSI_PID = 0x5720;

function findFnirsiDisks(registry) {
  const disks = new Set();

  function walk(node, matchingDevice = false) {
    if (Array.isArray(node)) {
      for (const child of node) {
        walk(child, matchingDevice);
      }
      return;
    }

    if (!node || typeof node !== 'object') return;

    const isFnirsi =
      node.idVendor === FNIRSI_VID &&
      node.idProduct === FNIRSI_PID;

    const matching = matchingDevice || isFnirsi;

    if (matching && typeof node['BSD Name'] === 'string') {
      disks.add(node['BSD Name']);
    }

    for (const child of node.IORegistryEntryChildren || []) {
      walk(child, matching);
    }
  }

  walk(registry);

  return [...disks];
}

const { execFileSync, spawnSync } = require('node:child_process');

function resolveMountPoint(disk) {
  if (!/^disk\d+(s\d+)?$/.test(disk)) {
    return null;
  }

  try {
    const plist = execFileSync(
      'diskutil',
      ['info', '-plist', disk],
      {
        encoding: 'buffer',
        timeout: 10000
      }
    );

    const result = spawnSync(
      'plutil',
      ['-extract', 'MountPoint', 'raw', '-'],
      {
        input: plist,
        encoding: 'utf8',
        timeout: 10000
      }
    );

    if (result.error || result.status !== 0) {
      return null;
    }

    const mountPoint = result.stdout.trim();

    return mountPoint.startsWith('/Volumes/')
      ? mountPoint
      : null;

  } catch (error) {
    return null;
  }
}

function defaultHelperPath() {
  if (process.resourcesPath &&
      process.resourcesPath.includes('.app/Contents/Resources')) {
    return path.join(process.resourcesPath, 'fnirsi-discovery');
  }

  return path.resolve(__dirname, '../build/macos/fnirsi-discovery');
}

function listMacDrives(helperPath = defaultHelperPath()) {
  let disks;

  try {
    const output = execFileSync(helperPath, {
      encoding: 'utf8',
      timeout: 10000
    });

    const parsed = JSON.parse(output);
    if (!Array.isArray(parsed.disks)) {
      return [];
    }

    disks = parsed.disks;
  } catch (error) {
    console.error('macOS FNIRSI discovery failed:', error.message);
    return [];
  }

  const drives = [];

  for (const disk of disks) {
    const mountPoint = resolveMountPoint(disk);
    if (!mountPoint) continue;

    drives.push({
      DeviceID: mountPoint,
      Mountpoint: mountPoint,
      VolumeName: path.basename(mountPoint),
      DriveType: 2,
      UsbModel: 'FNIRSI 2C23T',
      DevicePath: `/dev/${disk}`
    });
  }

  return drives;
}

module.exports = {
  findFnirsiDisks,
  resolveMountPoint,
  listMacDrives
};
