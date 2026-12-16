//
//  storage_safety.test.js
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
  StorageSafety,
  classifyStoragePath
} = require('../src/storage_safety');

test('storage safety classifies protected and safe paths', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-safety-'));

  try {
    const volume = path.join(root, 'FNIRSI');
    const local = path.join(root, 'Documents');

    fs.mkdirSync(volume);
    fs.mkdirSync(local);

    assert.equal(
      classifyStoragePath(path.join(volume, 'test.csv'), volume),
      StorageSafety.PROTECTED
    );

    assert.equal(
      classifyStoragePath(path.join(local, 'test.csv'), volume),
      StorageSafety.SAFE
    );

    assert.equal(
      classifyStoragePath(path.join(root, 'Missing', 'test.csv'), volume),
      StorageSafety.UNVERIFIED
    );

    assert.equal(
      classifyStoragePath(path.join(local, 'test.csv'), path.join(root, 'Disconnected')),
      StorageSafety.UNVERIFIED
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('storage safety detects symbolic links into protected storage', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-symlink-'));

  try {
    const volume = path.join(root, 'FNIRSI');
    const link = path.join(root, 'LinkedVolume');

    fs.mkdirSync(volume);
    fs.symlinkSync(volume, link, process.platform === 'win32' ? 'junction' : 'dir');

    assert.equal(
      classifyStoragePath(path.join(link, 'test.csv'), volume),
      StorageSafety.PROTECTED
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('storage safety permits local exports when FNIRSI is disconnected', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-offline-'));

  try {
    const local = path.join(root, 'Documents');
    fs.mkdirSync(local);

    assert.equal(
      classifyStoragePath(path.join(local, 'test.csv'), null),
      StorageSafety.SAFE
    );

    assert.equal(
      classifyStoragePath('/Volumes/NO NAME/test.csv', null),
      StorageSafety.UNVERIFIED
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
