const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const deviceManager = require('./device_manager');
const serialManager = require('./serial_manager');
const i18n = require('./i18n/main');
const updater = require('./updater');
const fwFlasher = require('./fw_flasher');
const openscopeReleases = require('./openscope_releases');
const thermalPrinter = require('./thermal_printer');
const obsServer = require('./obs_server');
const { createCsvSaveHandler } = require('./csv_export');

let mainWindow = null;
let printerWindow = null;
let obsWindow = null;
let hudWindow = null;
let obsServerRunning = false;
let pollTimer = null;
let previousStatusJson = '';

function notifyObsStreamActive() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const active = Boolean(
    obsServerRunning ||
    (obsWindow && !obsWindow.isDestroyed()) ||
    (hudWindow && !hudWindow.isDestroyed())
  );
  mainWindow.webContents.send('obs:stream-active', active);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 480,
    minHeight: 420,
    show: false,
    backgroundColor: '#0a0d14',
    title: 'Open2C23T Studio',
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'Escape' && mainWindow.isFullScreen()) {
      event.preventDefault();
      mainWindow.setFullScreen(false);
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer/index.html'));

  // Web Serial API permission handler for live USB-CDC COM port streaming
  const ses = mainWindow.webContents.session;
  ses.on('select-serial-port', (event, portList, webContents, callback) => {
    event.preventDefault();
    if (portList && portList.length > 0) {
      callback(portList[0].portId);
    } else {
      callback('');
    }
  });
  ses.setPermissionCheckHandler((webContents, permission) => {
    if (permission === 'serial') return true;
    return false;
  });
  ses.setDevicePermissionHandler((details) => {
    if (details.deviceType === 'serial') return true;
    return false;
  });

  // Start polling device status every 1500ms
  pollTimer = setInterval(async () => {
    try {
      const status = await deviceManager.scanDrives();
      const currentJson = JSON.stringify(status);
      if (currentJson !== previousStatusJson && mainWindow && !mainWindow.isDestroyed()) {
        previousStatusJson = currentJson;
        mainWindow.webContents.send('device:status-changed', status);
      }
    } catch (e) {
      console.error('Poll error:', e);
    }
  }, 1500);

  // Automatic background Serial DMM telemetric streaming
  serialManager.start(
    (line) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-line', line);
      }
    },
    (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-status', status);
      }
    },
    (logEvent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-log', logEvent);
      }
    }
  );

  mainWindow.on('closed', () => {
    if (pollTimer) clearInterval(pollTimer);
    serialManager.stop();
    obsServerRunning = false;
    obsServer.stop().catch(() => {});
    if (obsWindow && !obsWindow.isDestroyed()) obsWindow.close();
    if (hudWindow && !hudWindow.isDestroyed()) hudWindow.close();
    mainWindow = null;
  });
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    serialManager.setLogDirectory(app.getPath('userData'));
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    serialManager.stop();
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    serialManager.stop();
    obsServerRunning = false;
    obsServer.stop().catch(() => {});
  });
}

// --- IPC HANDLERS ---

ipcMain.handle('device:get-status', async () => {
  return await deviceManager.scanDrives();
});

ipcMain.handle('dmm:send-command', async (_event, cmd) => {
  return serialManager.sendCommand(cmd);
});

ipcMain.handle('dmm:list-ports', async () => {
  return await serialManager.listPorts();
});

ipcMain.handle('dmm:set-port', async (_event, port) => {
  serialManager.setPreferredPort(port);
  return { success: true, preferredPort: serialManager.preferredPort };
});

ipcMain.handle('dmm:get-port', async () => {
  return { preferredPort: serialManager.preferredPort, currentPort: serialManager.currentPort };
});

ipcMain.handle('dmm:reconnect-serial', async () => {
  serialManager.stop();
  serialManager.start(
    (line) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-line', line);
      }
    },
    (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-status', status);
      }
    },
    (logEvent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('dmm:serial-log', logEvent);
      }
    }
  );
  return { success: true };
});

ipcMain.handle('device:get-screenshots', async () => {
  return deviceManager.getScreenshots();
});

ipcMain.handle('device:save-waveform', async (_event, { filename, points }) => {
  return deviceManager.saveWaveformCsv(filename, points);
});

ipcMain.handle('device:select-firmware-file', async (_event, targetHw) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: i18n.t('fw.select_dialog_title'),
    properties: ['openFile'],
    filters: [{ name: i18n.t('fw.bin_filter'), extensions: ['bin'] }]
  });
  if (res.canceled || !res.filePaths.length) {
    return null;
  }
  const filePath = res.filePaths[0];
  const validation = fwFlasher.validateFirmwareFile(filePath, targetHw || deviceManager.currentStatus.hwVersion);
  return { filePath, validation };
});

ipcMain.handle('device:validate-firmware-file', async (_event, { filePath, targetHw }) => {
  return fwFlasher.validateFirmwareFile(filePath, targetHw || deviceManager.currentStatus.hwVersion);
});

ipcMain.handle('device:flash-firmware', async (_event, { filePath, targetHw }) => {
  if (process.platform === 'darwin') {
    return {
      success: false,
      error: 'Firmware flashing is not supported on macOS.'
    };
  }

  return await deviceManager.flashFirmware(filePath, targetHw);
});

ipcMain.handle('device:fetch-latest-openscope', async (_event, payload) => {
  const rawHw = payload && typeof payload === 'object' ? payload.targetHw : payload;
  const channel = payload && typeof payload === 'object' && payload.channel ? payload.channel : 'neoscope';
  const currentVersion = payload && typeof payload === 'object' ? payload.currentVersion || null : null;
  const hw = rawHw || deviceManager.currentStatus.hwVersion;
  const cacheDir = path.join(app.getPath('userData'), 'firmware-cache');
  return await openscopeReleases.fetchAndDownloadLatestOpenScope(hw, cacheDir, channel, currentVersion);
});

ipcMain.handle('system:open-explorer', async (_event, targetPath) => {
  if (targetPath) {
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.isDirectory()) {
        await shell.openPath(targetPath);
      } else {
        shell.showItemInFolder(targetPath);
      }
      return true;
    }
  }
  return false;
});

ipcMain.handle('system:open-file', async (_event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    await shell.openPath(filePath);
    return true;
  }
  return false;
});

ipcMain.handle('i18n:set-language', (_event, lang) => i18n.setLang(lang));

ipcMain.handle(
  'system:save-csv',
  createCsvSaveHandler({
    showSaveDialog: (options) =>
      dialog.showSaveDialog(mainWindow, options),

    scanDrives: () => deviceManager.scanDrives(),

    translate: (key) => i18n.t(key)
  })
);

ipcMain.handle('system:select-directory', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory']
  });
  if (!res.canceled && res.filePaths.length > 0) {
    return res.filePaths[0];
  }
  return null;
});

ipcMain.handle('updater:get-version', () => app.getVersion());

ipcMain.handle('updater:check', async () => {
  return await updater.checkForUpdates(app.getVersion());
});

ipcMain.handle('updater:install', async (_event, asset) => {
  return await updater.downloadAndInstall(
    asset,
    (percent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('updater:progress', percent);
      }
    },
    app
  );
});

ipcMain.handle('printer:list-ports', async () => {
  return await thermalPrinter.listPrinterPorts();
});

ipcMain.handle('printer:open-window', (_event, opts = {}) => {
  const kind = opts && typeof opts.kind === 'string' ? opts.kind : '';
  if (printerWindow && !printerWindow.isDestroyed()) {
    if (printerWindow.isMinimized()) printerWindow.restore();
    printerWindow.show();
    printerWindow.focus();
    if (kind) {
      printerWindow.webContents.send('printer:set-kind', kind);
    }
    return true;
  }

  printerWindow = new BrowserWindow({
    parent: mainWindow || undefined,
    width: 620,
    height: 700,
    minWidth: 500,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    title: 'Open2C23T – Print',
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  printerWindow.setMenuBarVisibility(false);
  printerWindow.once('ready-to-show', () => {
    if (printerWindow && !printerWindow.isDestroyed()) {
      printerWindow.show();
      printerWindow.focus();
    }
  });
  printerWindow.on('closed', () => {
    printerWindow = null;
  });
  const filePath = path.join(__dirname, 'renderer', 'printer_window.html');
  if (kind) {
    printerWindow.loadFile(filePath, { query: { kind } });
  } else {
    printerWindow.loadFile(filePath);
  }
  return true;
});

ipcMain.handle('printer:get-snapshot', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    return await mainWindow.webContents.executeJavaScript(
      'window.__getPrinterSnapshot ? window.__getPrinterSnapshot() : null'
    );
  } catch (_err) {
    return null;
  }
});

ipcMain.handle('printer:open-bt-settings', async () => {
  if (process.platform === 'win32') {
    await shell.openExternal('ms-settings:bluetooth');
    return true;
  }
  return false;
});

ipcMain.handle('printer:system-print', async (_event, payload) => {
  if (!payload || !payload.dataUrl) {
    return { ok: false, error: 'Missing report image' };
  }
  let printWin = null;
  try {
    printWin = new BrowserWindow({
      parent: (printerWindow && !printerWindow.isDestroyed()) ? printerWindow : (mainWindow || undefined),
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });
    const safeTitle = String(payload.title || 'Open2C23T Lab Report').replace(/[<>&"]/g, '');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        html, body { margin: 0; padding: 0; background: #fff; text-align: center; }
        img { max-width: 100%; max-height: 265mm; height: auto; display: block; margin: 0 auto; }
      </style></head><body><img src="${payload.dataUrl}" alt="${safeTitle}"></body></html>`;
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await printWin.webContents.executeJavaScript(
      'new Promise((resolve) => { const img = document.querySelector("img"); if (!img || img.complete) return resolve(); img.onload = img.onerror = () => resolve(); })'
    );
    const result = await new Promise((resolve) => {
      printWin.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
        resolve({ ok: Boolean(success), error: success ? undefined : failureReason });
      });
    });
    return result;
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    if (printWin && !printWin.isDestroyed()) {
      printWin.close();
    }
  }
});

ipcMain.handle('printer:print-rgba', async (_event, payload) => {
  if (!payload || !payload.port || !payload.rgbaBase64 || !payload.width || !payload.height) {
    return { ok: false, error: 'Missing print payload' };
  }
  try {
    const rgba = Buffer.from(payload.rgbaBase64, 'base64');
    const escpos = thermalPrinter.encodeRgbaToEscPos(rgba, payload.width, payload.height, {
      density: payload.density === undefined ? 1 : Number(payload.density),
      feedLines: payload.feedLines === undefined ? 8 : Number(payload.feedLines),
      dither: payload.dither === 'floyd-steinberg' ? 'floyd-steinberg' : 'threshold'
    });
    return await thermalPrinter.sendToSerialPrinter(payload.port, escpos, {
      baudRate: Number(payload.baudRate) || 9600
    });
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

// --- OBS OVERLAY & MINI-HUD IPC HANDLERS ---

function getObsStatusPayload() {
  return {
    ...obsServer.getStatus(),
    hudOpen: Boolean(hudWindow && !hudWindow.isDestroyed()),
    hudAlwaysOnTop: hudWindow && !hudWindow.isDestroyed() ? hudWindow.isAlwaysOnTop() : true
  };
}

ipcMain.handle('obs:open-window', () => {
  if (obsWindow && !obsWindow.isDestroyed()) {
    if (obsWindow.isMinimized()) obsWindow.restore();
    obsWindow.show();
    obsWindow.focus();
    notifyObsStreamActive();
    return true;
  }

  obsWindow = new BrowserWindow({
    parent: mainWindow || undefined,
    width: 660,
    height: 740,
    minWidth: 540,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    title: 'Open2C23T – OBS & Mini-HUD',
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  obsWindow.setMenuBarVisibility(false);
  obsWindow.once('ready-to-show', () => {
    if (obsWindow && !obsWindow.isDestroyed()) {
      obsWindow.show();
      obsWindow.focus();
      notifyObsStreamActive();
    }
  });
  obsWindow.on('closed', () => {
    obsWindow = null;
    notifyObsStreamActive();
  });
  obsWindow.loadFile(path.join(__dirname, 'renderer', 'obs_window.html'));
  return true;
});

ipcMain.handle('obs:get-status', () => getObsStatusPayload());

ipcMain.handle('obs:start-server', async (_event, payload = {}) => {
  try {
    const port = payload && payload.port !== undefined ? Number(payload.port) : undefined;
    await obsServer.start(port);
    obsServerRunning = true;
    notifyObsStreamActive();
    return { ok: true, ...getObsStatusPayload() };
  } catch (err) {
    obsServerRunning = false;
    notifyObsStreamActive();
    return { ok: false, error: err && err.message ? err.message : String(err), ...getObsStatusPayload() };
  }
});

ipcMain.handle('obs:stop-server', async () => {
  await obsServer.stop();
  obsServerRunning = false;
  notifyObsStreamActive();
  return { ok: true, ...getObsStatusPayload() };
});

ipcMain.on('obs:push-state', (_event, snapshot) => {
  obsServer.updateState(snapshot);
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.webContents.send('obs:state-update', snapshot);
  }
  if (obsWindow && !obsWindow.isDestroyed()) {
    obsWindow.webContents.send('obs:state-update', snapshot);
  }
});

ipcMain.handle('obs:open-hud', (_event, opts = {}) => {
  const view = opts && typeof opts.view === 'string' ? opts.view : 'auto';
  const bg = opts && typeof opts.bg === 'string' ? opts.bg : 'glass';
  const alwaysOnTop = opts && opts.alwaysOnTop !== undefined ? Boolean(opts.alwaysOnTop) : true;

  if (hudWindow && !hudWindow.isDestroyed()) {
    if (hudWindow.isMinimized()) hudWindow.restore();
    hudWindow.setAlwaysOnTop(alwaysOnTop);
    hudWindow.show();
    hudWindow.focus();
    notifyObsStreamActive();
    return { ok: true, ...getObsStatusPayload() };
  }

  hudWindow = new BrowserWindow({
    width: 480,
    height: 280,
    minWidth: 300,
    minHeight: 150,
    alwaysOnTop,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0a0e18',
    title: 'Open2C23T – Mini-HUD',
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false
    }
  });
  hudWindow.setMenuBarVisibility(false);
  hudWindow.once('ready-to-show', () => {
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.show();
      hudWindow.focus();
      notifyObsStreamActive();
    }
  });
  hudWindow.on('closed', () => {
    hudWindow = null;
    notifyObsStreamActive();
  });
  hudWindow.loadFile(path.join(__dirname, 'renderer', 'hud_window.html'), {
    query: { view, bg }
  });
  return { ok: true, ...getObsStatusPayload() };
});

ipcMain.handle('obs:close-hud', () => {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.close();
  }
  return { ok: true, ...getObsStatusPayload() };
});

ipcMain.handle('obs:set-hud-top', (_event, flag) => {
  const top = Boolean(flag);
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.setAlwaysOnTop(top);
  }
  return { ok: true, alwaysOnTop: top };
});

ipcMain.handle('obs:get-snapshot', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    return await mainWindow.webContents.executeJavaScript(
      'window.__getObsSnapshot ? window.__getObsSnapshot() : null'
    );
  } catch (_err) {
    return null;
  }
});
