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

function makeInjectedScript() {
  return `
<style>
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
</style>
<script>
(function () {
  localStorage.setItem('lang', 'de');
  localStorage.setItem('theme', 'dark');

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
      firmware: 'v1.5.0',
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
    setLanguage: () => Promise.resolve(),
    sendDmmCommand: () => Promise.resolve({ ok: true }),
    getAppVersion: () => Promise.resolve('1.5.0'),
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
        firmware: 'v1.5.0'
      }));
      listeners.dmmStatus.forEach((cb) => cb({ connected: true, port: 'COM4' }));
      emitLine('$VER,v1.5.0,HW4.0');

      if (view === 'dmm') {
        emitLog('info', 'Verbunden mit COM4 (115200 Baud)');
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
        emitLog('rx', 'RX <- $VER,v1.5.0,HW4.0');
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
      }
    }, 80);
  });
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
  const injectedHtml = indexHtml.replace(
    '<script src="../i18n/core.js"></script>',
    `${makeInjectedScript()}\n  <script src="../i18n/core.js"></script>`
  );
  const tmpHtml = path.join(RENDERER_DIR, '_preview_capture.html');
  fs.writeFileSync(tmpHtml, injectedHtml, 'utf8');

  const views = [
    { view: 'dmm', out: 'dmm_studio.jpg' },
    { view: 'scope', out: 'scope_studio.jpg' },
    { view: 'generator', out: 'dds_generator.jpg' },
  ];

  try {
    for (const item of views) {
      const tmpPng = path.join(OUT_DIR, `_tmp_${item.view}.png`);
      const outJpg = path.join(OUT_DIR, item.out);
      const url = 'file:///' + tmpHtml.replace(/\\/g, '/') + `?view=${item.view}`;
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--virtual-time-budget=4500',
          '--window-size=1440,860',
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
    if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
  }
}

main();
