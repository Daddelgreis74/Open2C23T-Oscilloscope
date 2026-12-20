const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getStatus: () => ipcRenderer.invoke('device:get-status'),
  onStatusChange: (callback) => ipcRenderer.on('device:status-changed', (_event, value) => callback(value)),
  getScreenshots: () => ipcRenderer.invoke('device:get-screenshots'),
  saveWaveformCsv: (filename, points) => ipcRenderer.invoke('device:save-waveform', { filename, points }),
  selectFirmwareFile: (targetHw) => ipcRenderer.invoke('device:select-firmware-file', targetHw),
  validateFirmwareFile: (filePath, targetHw) => ipcRenderer.invoke('device:validate-firmware-file', { filePath, targetHw }),
  flashFirmware: (filePath, targetHw) => ipcRenderer.invoke('device:flash-firmware', { filePath, targetHw }),
  fetchLatestOpenScope: (targetHw, channel, currentVersion) => ipcRenderer.invoke('device:fetch-latest-openscope', { targetHw, channel, currentVersion }),
  openInExplorer: (pathStr) => ipcRenderer.invoke('system:open-explorer', pathStr),
  openFile: (pathStr) => ipcRenderer.invoke('system:open-file', pathStr),
  saveCsv: (defaultName, content) => ipcRenderer.invoke('system:save-csv', { defaultName, content }),
  selectDirectory: () => ipcRenderer.invoke('system:select-directory'),
  onDmmLine: (callback) => ipcRenderer.on('dmm:serial-line', (_event, line) => callback(line)),
  onDmmStatus: (callback) => ipcRenderer.on('dmm:serial-status', (_event, status) => callback(status)),
  onDmmLog: (callback) => ipcRenderer.on('dmm:serial-log', (_event, log) => callback(log)),
  reconnectSerial: () => ipcRenderer.invoke('dmm:reconnect-serial'),
  listSerialPorts: () => ipcRenderer.invoke('dmm:list-ports'),
  setSerialPort: (port) => ipcRenderer.invoke('dmm:set-port', port),
  getSerialPort: () => ipcRenderer.invoke('dmm:get-port'),
  setLanguage: (lang) => ipcRenderer.invoke('i18n:set-language', lang),
  sendDmmCommand: (cmd) => ipcRenderer.invoke('dmm:send-command', cmd),
  getAppVersion: () => ipcRenderer.invoke('updater:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: (asset) => ipcRenderer.invoke('updater:install', asset),
  onUpdateProgress: (callback) => ipcRenderer.on('updater:progress', (_event, percent) => callback(percent))
});
