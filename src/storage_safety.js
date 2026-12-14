//
//  storage_safety.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-14.
//

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const StorageSafety = Object.freeze({
  PROTECTED: 'PROTECTED',
  SAFE: 'SAFE',
  UNVERIFIED: 'UNVERIFIED'
});

function classifyStoragePath(targetPath, mountPoint) {
  if (typeof targetPath !== 'string' || !targetPath.trim()) {
    return StorageSafety.UNVERIFIED;
  }

  try {
    const target = path.resolve(targetPath);
    const parent = fs.realpathSync(path.dirname(target));
    const resolved = path.join(parent, path.basename(target));

    const actualTarget = fs.existsSync(resolved)
      ? fs.realpathSync(resolved)
      : resolved;

    if (mountPoint) {
      const volume = fs.realpathSync(mountPoint);
      const relative = path.relative(volume, actualTarget);

      const inside =
        relative === '' ||
        (
          relative !== '..' &&
          !relative.startsWith('..' + path.sep) &&
          !path.isAbsolute(relative)
        );

      if (inside) {
        return StorageSafety.PROTECTED;
      }
    }

    // Without a confirmed FNIRSI mount, do not authorize
    // writes to removable volumes.
    if (!mountPoint &&
        (actualTarget === '/Volumes' ||
         actualTarget.startsWith('/Volumes/'))) {
      return StorageSafety.UNVERIFIED;
    }

    return StorageSafety.SAFE;

  } catch (error) {
    return StorageSafety.UNVERIFIED;
  }
}

function canExportCsv(targetPath, mountPoint) {
  return classifyStoragePath(targetPath, mountPoint) === StorageSafety.SAFE;
}

module.exports = {
  StorageSafety,
  classifyStoragePath,
  canExportCsv
};
