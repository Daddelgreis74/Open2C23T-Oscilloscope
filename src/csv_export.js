//
//  csv_export.js
//
//
//  Created by Aleksei Petrinchuk on 2026-12-14.
//


'use strict';

const fs = require('node:fs');
const { StorageSafety, classifyStoragePath } = require('./storage_safety');

async function exportCsv({
  filePath,
  content,
  mountPoint,
  platform = process.platform,
  writeFile = fs.writeFileSync
}) {
  if (!filePath) {
    return { success: false };
  }

  if (platform === 'darwin') {
    const safety = classifyStoragePath(filePath, mountPoint);

    if (safety !== StorageSafety.SAFE) {
      return {
        success: false,
        error: `CSV export blocked: destination is ${safety}.`
      };
    }
  }

  writeFile(filePath, content, 'utf8');

  return {
    success: true,
    filePath
  };
}

function createCsvSaveHandler({
  showSaveDialog,
  scanDrives,
  translate,
  platform = process.platform,
  exportFunction = exportCsv
}) {
  return async (_event, { defaultName, content }) => {
    const res = await showSaveDialog({
      title: translate('main.save_csv_title'),
      defaultPath: defaultName || 'dmm_measurements.csv',
      filters: [
        {
          name: translate('main.csv_filter'),
          extensions: ['csv']
        }
      ]
    });

    if (res.canceled || !res.filePath) {
      return { success: false };
    }

    let mountPoint = null;

    if (platform === 'darwin') {
      const status = await scanDrives();

      mountPoint = status.connected
        ? status.driveLetter
        : null;
    }

    return exportFunction({
      filePath: res.filePath,
      content,
      mountPoint,
      platform
    });
  };
}

module.exports = {
  exportCsv,
  createCsvSaveHandler
};
