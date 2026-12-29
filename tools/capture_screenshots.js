'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RENDERER_DIR = path.join(ROOT, 'src', 'renderer');
const OUT_DIR = path.join(ROOT, 'assets', 'screenshots');

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Neither Chrome nor Edge was found.');
}

function makeMainInjectedScript() {
  return `
<style>
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
</style>
<script>
(function () {
  localStorage.setItem('language', 'en');
  localStorage.setItem('theme', 'dark');
  localStorage.setItem('sidebarCollapsed', 'false');
  localStorage.setItem('sidebarRemoteCollapsed', 'false');

  let fakeNow = Date.now() - 56000;
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(fakeNow);
      else super(...args);
    }
    static now() {
      return fakeNow;
    }
  };

  const listeners = {
    status: [],
    dmmLine: [],
    dmmStatus: [],
    dmmLog: [],
    updProg: [],
  };

  window.api = {
    getStatus: () => Promise.resolve({
      connected: true,
      driveLetter: 'E:',
      drive: 'E:\\\\',
      label: 'OPEN2C23T',
      hw: 'HW4.0 (Gowin GW1N-UV2 FPGA)',
      firmware: 'v1.9.8',
      model: 'FNIRSI 2C23T'
    }),
    onStatusChange: (cb) => listeners.status.push(cb),
    getScreenshots: () => Promise.resolve([]),
    saveWaveformCsv: () => Promise.resolve({ ok: true }),
    selectFirmwareFile: () => Promise.resolve(null),
    validateFirmwareFile: () => Promise.resolve({ valid: true }),
    flashFirmware: () => Promise.resolve({ ok: true }),
    fetchLatestOpenScope: () => Promise.resolve({ ok: true }),
    openInExplorer: () => Promise.resolve(),
    openFile: () => Promise.resolve(),
    saveCsv: () => Promise.resolve({ ok: true }),
    selectDirectory: () => Promise.resolve(null),
    onDmmLine: (cb) => listeners.dmmLine.push(cb),
    onDmmStatus: (cb) => listeners.dmmStatus.push(cb),
    onDmmLog: (cb) => listeners.dmmLog.push(cb),
    reconnectSerial: () => Promise.resolve({ ok: true }),
    listSerialPorts: () => Promise.resolve(['COM4']),
    setSerialPort: () => Promise.resolve('AUTO'),
    getSerialPort: () => Promise.resolve('AUTO'),
    listPrinterPorts: () => Promise.resolve({
      ok: true,
      ports: [{ path: 'COM14', label: 'COM14 — YHK-MBP-32 (Bluetooth)', isBluetooth: true }]
    }),
    printThermalRgba: () => Promise.resolve({ ok: true, bytes: 18432 }),
    systemPrintReport: () => Promise.resolve({ ok: true }),
    openBluetoothSettings: () => Promise.resolve(true),
    openPrinterWindow: () => Promise.resolve(true),
    getPrinterSnapshot: () => Promise.resolve(null),
    onPrinterSetKind: () => {},
    setLanguage: () => Promise.resolve(),
    sendDmmCommand: () => Promise.resolve({ ok: true }),
    getAppVersion: () => Promise.resolve('1.9.8'),
    checkForUpdates: () => Promise.resolve({ available: false }),
    installUpdate: () => Promise.resolve(),
    onUpdateProgress: (cb) => listeners.updProg.push(cb)
  };

  function emitLine(line) {
    listeners.dmmLine.forEach((cb) => cb(line));
  }

  function emitLog(type, text) {
    const now = new Date().toTimeString().slice(0, 8) + '.120';
    listeners.dmmLog.forEach((cb) => cb({ ts: now, type, text }));
  }

  function makeWaveHex(fn) {
    let out = '';
    for (let i = 0; i < 300; i++) {
      const v = Math.max(8, Math.min(247, Math.round(fn(i))));
      out += v.toString(16).padStart(2, '0').toUpperCase();
    }
    return out;
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      const params = new URLSearchParams(location.search);
      const view = params.get('view') || 'dmm';

      listeners.status.forEach((cb) => cb({
        connected: true,
        driveLetter: 'E:',
        drive: 'E:\\\\',
        label: 'OPEN2C23T',
        hw: 'HW4.0 (Gowin GW1N-UV2 FPGA)',
        firmware: 'v1.9.8'
      }));
      listeners.dmmStatus.forEach((cb) => cb({ connected: true, port: 'COM4' }));
      emitLine('$VER,v1.9.8,HW4.0');

      if (view === 'dmm') {
        emitLine('$MODE,DMM');
        emitLog('info', 'Connected to COM4 (115200 baud)');
        const vals = [
          '5.012', '5.018', '5.024', '5.031', '5.028',
          '5.035', '5.041', '5.046', '5.039', '5.034',
          '5.029', '5.022', '5.019', '5.026', '5.033',
          '5.038', '5.044', '5.037', '5.031', '5.032'
        ];
        vals.forEach((v) => {
          fakeNow += 2800;
          emitLine('$DMM,DCV,' + v + ',V,OK');
        });
        emitLine('$DMMSTATE,0,0,');
        emitLog('rx', 'RX <- $VER,v1.9.8,HW4.0');
        emitLog('rx', 'RX <- $DMM,DCV,5.031,V,OK');
        emitLog('rx', 'RX <- $DMM,DCV,5.032,V,OK');
        emitLog('rx', 'RX <- $DMMSTATE,0,0,');
      } else if (view === 'scope') {
        const tabBtn = document.querySelector('[data-tab="scope"]');
        if (tabBtn) tabBtn.click();
        emitLine('$MODE,SCOPE');
        emitLine('$SCOPE,500uS,1V,1V,1000,3300,2000,2400,1,1,1');
        const w1 = makeWaveHex((i) => 128 + 48 * Math.sin((i / 300) * Math.PI * 4));
        const w2 = makeWaveHex((i) => 128 + 38 * Math.sin((i / 300) * Math.PI * 8 + 0.6) + 12 * Math.sin((i / 300) * Math.PI * 24));
        emitLine('$WAVE,1,' + w1);
        emitLine('$WAVE,2,' + w2);
      } else if (view === 'generator') {
        const tabBtn = document.querySelector('[data-tab="generator"]');
        if (tabBtn) tabBtn.click();
        const ecgBtn = document.querySelector('[data-preset="ecg"]');
        if (ecgBtn) ecgBtn.click();
        emitLine('$MODE,GEN');
        emitLine('$GEN,1,1000,0,2500');
      }
    }, 100);
  });
})();
</script>
`;
}

function makePrinterInjectedScript() {
  return `
<style>
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
</style>
<script>
(function () {
  localStorage.setItem('language', 'en');
  localStorage.setItem('theme', 'dark');
  localStorage.setItem('open2c23t.printerMode', 'thermal');
  localStorage.setItem('open2c23t.printerPort', 'COM14');
  localStorage.setItem('open2c23t.printerWidth', '384');
  localStorage.setItem('open2c23t.printerDensity', '1');

  const wave1 = [];
  const wave2 = [];
  for (let i = 0; i < 300; i++) {
    wave1.push(Math.max(8, Math.min(247, Math.round(128 + 52 * Math.sin((i / 300) * Math.PI * 4)))));
    wave2.push(Math.max(8, Math.min(247, Math.round(128 + 36 * Math.sin((i / 300) * Math.PI * 8 + 0.6)))));
  }

  window.api = {
    getPrinterSnapshot: () => Promise.resolve({
      tab: 'scope',
      lang: 'en',
      theme: 'dark',
      fwFooter: 'FNIRSI 2C23T • HW4.0',
      scope: {
        tb: '500uS',
        v1: '1V',
        v2: '1V',
        running: true,
        wave1,
        wave2,
        offsetCh1: 1.5,
        offsetCh2: -1.5,
        ch1Freq: '1.000 kHz',
        ch1Vpp: '3.30 Vpp',
        ch2Freq: '2.000 kHz',
        ch2Vpp: '2.40 Vpp',
        fallbackDataUrl: null
      },
      dmm: { mode: 'DCV', val: '5.032', unit: 'V', min: '5.012', max: '5.046', avg: '5.030' },
      gallery: { title: 'Screenshot', dataUrl: null }
    }),
    listPrinterPorts: () => Promise.resolve({
      ok: true,
      ports: [{ path: 'COM14', label: 'COM14 — YHK-MBP-32 (Bluetooth)', isBluetooth: true }]
    }),
    printThermalRgba: () => Promise.resolve({ ok: true, bytes: 18432 }),
    systemPrintReport: () => Promise.resolve({ ok: true }),
    openBluetoothSettings: () => Promise.resolve(true),
    onPrinterSetKind: () => {}
  };
})();
</script>
`;
}

function convertPngToJpg(pngPath, jpgPath) {
  const ps = `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${pngPath.replace(/'/g, "''")}')
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]92)
$img.Save('${jpgPath.replace(/'/g, "''")}', $codec, $ep)
$img.Dispose()
`;
  execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'pipe' });
}

function main() {
  const browser = findBrowser();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const indexHtml = fs.readFileSync(path.join(RENDERER_DIR, 'index.html'), 'utf8');
  const injectedMainHtml = indexHtml.replace(
    '<script src="../i18n/core.js"></script>',
    `${makeMainInjectedScript()}\n  <script src="../i18n/core.js"></script>`
  );
  const tmpMainHtml = path.join(RENDERER_DIR, '_preview_capture.html');
  fs.writeFileSync(tmpMainHtml, injectedMainHtml, 'utf8');

  const printerHtml = fs.readFileSync(path.join(RENDERER_DIR, 'printer_window.html'), 'utf8');
  const injectedPrinterHtml = printerHtml.replace(
    '<script src="../i18n/core.js"></script>',
    `${makePrinterInjectedScript()}\n  <script src="../i18n/core.js"></script>`
  );
  const tmpPrinterHtml = path.join(RENDERER_DIR, '_preview_printer_capture.html');
  fs.writeFileSync(tmpPrinterHtml, injectedPrinterHtml, 'utf8');

  const views = [
    { view: 'dmm', out: 'dmm_studio.jpg', html: tmpMainHtml, size: '1600,980', query: '?view=dmm' },
    { view: 'scope', out: 'scope_studio.jpg', html: tmpMainHtml, size: '1600,980', query: '?view=scope' },
    { view: 'generator', out: 'dds_generator.jpg', html: tmpMainHtml, size: '1600,980', query: '?view=generator' },
    { view: 'print', out: 'print_studio.jpg', html: tmpPrinterHtml, size: '640,740', query: '?kind=scope' },
  ];

  try {
    for (const item of views) {
      const tmpPng = path.join(OUT_DIR, `_tmp_${item.view}.png`);
      const outJpg = path.join(OUT_DIR, item.out);
      const url = 'file:///' + item.html.replace(/\\/g, '/') + item.query;
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--virtual-time-budget=4500',
          `--window-size=${item.size}`,
          `--screenshot=${tmpPng}`,
          url,
        ],
        { stdio: 'pipe' }
      );
      convertPngToJpg(tmpPng, outJpg);
      if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
      console.log(`Captured ${outJpg} (${fs.statSync(outJpg).size} bytes)`);
    }
  } finally {
    if (fs.existsSync(tmpMainHtml)) fs.unlinkSync(tmpMainHtml);
    if (fs.existsSync(tmpPrinterHtml)) fs.unlinkSync(tmpPrinterHtml);
  }
}

main();
