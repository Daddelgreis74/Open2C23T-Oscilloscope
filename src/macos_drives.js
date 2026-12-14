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

const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

async function resolveMountPoint(disk) {
  if (!/^disk\d+(s\d+)?$/.test(disk)) {
    return null;
  }

  try {
    const { stdout: plist } = await execFileAsync(
        'diskutil',
        ['info', '-plist', disk],
        {
          encoding: 'buffer',
          timeout: 10000,
          maxBuffer: 64 * 1024
        }
    );

    return await new Promise((resolve) => {
      const child = spawn(
          'plutil',
          ['-extract', 'MountPoint', 'raw', '-'],
          {
            stdio: ['pipe', 'pipe', 'pipe'],
            timeout: 10000
          }
      );

      let output = '';
      let settled = false;

      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
          output += chunk;

          if (output.length > 64 * 1024) {
            child.kill();
            finish(null);
          }
      });

      child.on('error', () => finish(null));

      child.on('close', code => {
        if (code !== 0) return finish(null);

        const mountPoint = output.trim();

        finish(
          mountPoint.startsWith('/Volumes/')
            ? mountPoint
            : null
        );
      });

      child.stdin.on('error', () => finish(null));
      child.stdin.end(plist);
    });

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

async function listMacDrives(
  helperPath = defaultHelperPath(),
  timeoutMs = 10000
) {
  let disks;

  try {
    const { stdout: output } = await execFileAsync(helperPath, [], {
        encoding: 'utf8',
        timeout: timeoutMs,
        maxBuffer: 64 * 1024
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
    const mountPoint = await resolveMountPoint(disk);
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
