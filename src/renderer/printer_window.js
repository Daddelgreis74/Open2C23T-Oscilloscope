/* global I18nCore, I18nLocales, ScopeMath */
'use strict';

const PRINTER_MODE_KEY = 'open2c23t.printerMode';
const PRINTER_PORT_KEY = 'open2c23t.printerPort';
const PRINTER_DENSITY_KEY = 'open2c23t.printerDensity';
const PRINTER_WIDTH_KEY = 'open2c23t.printerWidth';

const LANGUAGES = ['de', 'fr', 'en', 'uk', 'ru'];
const translator = I18nCore.createTranslator(
  I18nLocales,
  I18nCore.resolveLanguage(localStorage.getItem('language'), navigator.language, LANGUAGES)
);
const t = (key, params) => translator.t(key, params);

let currentPrinterMode = localStorage.getItem(PRINTER_MODE_KEY) || 'system';
let lastKind = new URLSearchParams(window.location.search).get('kind') || '';
let latestSnapshot = null;
let isPrinting = false;

function setPrintButtonsDisabled(disabled) {
  for (const id of [
    'btnPrintTestReceipt',
    'btnPrintScopeReceipt',
    'btnPrintDmmReceipt',
    'btnPrintGalleryReceipt'
  ]) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = Boolean(disabled);
  }
}

function setStatus(text, isError = false) {
  const box = document.getElementById('printerStatusBox');
  if (!box) return;
  if (!text) {
    box.hidden = true;
    box.textContent = '';
    return;
  }
  box.hidden = false;
  box.textContent = text;
  box.style.color = isError ? '#f87171' : '#34d399';
  box.style.borderColor = isError ? 'rgba(248, 113, 113, 0.45)' : 'rgba(52, 211, 153, 0.45)';
}

function rgbaToBase64(uint8Array) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < uint8Array.length; i += chunk) {
    binary += String.fromCharCode.apply(null, uint8Array.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function formatReceiptTimestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function getTargetWidth() {
  if (currentPrinterMode === 'system') return 960;
  const selWidth = document.getElementById('selPrinterWidth');
  const v = Number(selWidth ? selWidth.value : (localStorage.getItem(PRINTER_WIDTH_KEY) || 384));
  return v === 576 ? 576 : 384;
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

async function fetchSnapshot() {
  try {
    if (window.api && window.api.getPrinterSnapshot) {
      const snap = await window.api.getPrinterSnapshot();
      if (snap) {
        latestSnapshot = snap;
        if (snap.theme) {
          document.documentElement.setAttribute('data-theme', snap.theme);
        }
        if (snap.lang && translator.lang !== snap.lang) {
          translator.setLang(snap.lang);
          I18nCore.applyTranslations(document, t);
          document.title = `Open2C23T – ${t('printer.title')}`;
        }
      }
    }
  } catch (_err) { /* keep latestSnapshot */ }
  return latestSnapshot;
}

async function buildScopeCanvas(snap, widthPx = getTargetWidth()) {
  const W = widthPx;
  const s = W / 384;
  const H = Math.round(470 * s);
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const c = cvs.getContext('2d');
  c.scale(s, s);
  const VW = 384;

  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, VW, 470);
  c.fillStyle = '#000000';
  c.strokeStyle = '#000000';

  let y = 24;
  c.font = 'bold 18px Cascadia Code, Consolas, monospace';
  c.fillText('OPEN2C23T LAB REPORT', 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`OSCILLOSCOPE  ${formatReceiptTimestamp()}`, 12, y);
  y += 8;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 10;

  const gx = 12, gy = y, gw = VW - 24, gh = 240;
  c.lineWidth = 2;
  c.strokeRect(gx, gy, gw, gh);
  c.lineWidth = 1;
  c.setLineDash([2, 4]);
  for (let i = 1; i < 12; i++) {
    const x = gx + (gw / 12) * i;
    c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy + gh); c.stroke();
  }
  for (let j = 1; j < 8; j++) {
    const yy = gy + (gh / 8) * j;
    c.beginPath(); c.moveTo(gx, yy); c.lineTo(gx + gw, yy); c.stroke();
  }
  c.setLineDash([]);

  const scope = (snap && snap.scope) || {};
  const countsPerDiv = (typeof ScopeMath !== 'undefined' && ScopeMath.COUNTS_PER_DIV) ? ScopeMath.COUNTS_PER_DIV : (20000 / 754);

  const drawTrace = (wave, dashed, lw, offsetDiv) => {
    if (!wave || wave.length < 2) return;
    c.save();
    c.beginPath();
    c.rect(gx + 1, gy + 1, gw - 2, gh - 2);
    c.clip();
    c.strokeStyle = '#000000';
    c.lineWidth = lw;
    if (dashed) c.setLineDash([8, 5]);
    const divY = gh / 8;
    const centerY = gy + gh / 2 - offsetDiv * divY;
    c.beginPath();
    const n = wave.length;
    for (let i = 0; i < n; i++) {
      const x = gx + (i / (n - 1)) * gw;
      const py = centerY - ((wave[i] - 128) / countsPerDiv) * divY;
      if (i === 0) c.moveTo(x, py);
      else c.lineTo(x, py);
    }
    c.stroke();
    c.restore();
  };

  const off1 = typeof scope.offsetCh1 === 'number' ? scope.offsetCh1 : 1.5;
  const off2 = typeof scope.offsetCh2 === 'number' ? scope.offsetCh2 : -1.5;
  if (scope.wave1 && scope.wave1.length > 1) drawTrace(scope.wave1, false, 3, off1);
  if (scope.wave2 && scope.wave2.length > 1) drawTrace(scope.wave2, true, 2.5, off2);

  if ((!scope.wave1 || scope.wave1.length < 2) && (!scope.wave2 || scope.wave2.length < 2) && scope.fallbackDataUrl) {
    try {
      const img = await loadImage(scope.fallbackDataUrl);
      c.drawImage(img, gx + 1, gy + 1, gw - 2, gh - 2);
    } catch (_err) { /* ignore */ }
  }

  y = gy + gh + 22;
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  c.fillText(`TB: ${scope.tb || '--'}   STATE: ${scope.running ? 'RUN' : 'HOLD'}`, 12, y);
  y += 20;
  c.fillText(`CH1 (solid):  ${scope.v1 || '1V'}`, 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`  Freq: ${scope.ch1Freq || '--'}  Vpp: ${scope.ch1Vpp || '--'}`, 12, y);
  y += 20;
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  c.fillText(`CH2 (dashed): ${scope.v2 || '1V'}`, 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`  Freq: ${scope.ch2Freq || '--'}  Vpp: ${scope.ch2Vpp || '--'}`, 12, y);
  y += 24;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 20;
  c.fillText((snap && snap.fwFooter) || 'FNIRSI 2C23T • Open2C23T', 12, y);
  return cvs;
}

function buildDmmCanvas(snap, widthPx = getTargetWidth()) {
  const W = widthPx;
  const s = W / 384;
  const H = Math.round(310 * s);
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const c = cvs.getContext('2d');
  c.scale(s, s);
  const VW = 384;

  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, VW, 310);
  c.fillStyle = '#000000';
  c.strokeStyle = '#000000';

  const dmm = (snap && snap.dmm) || {};
  let y = 24;
  c.font = 'bold 18px Cascadia Code, Consolas, monospace';
  c.fillText('OPEN2C23T LAB REPORT', 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`MULTIMETER   ${formatReceiptTimestamp()}`, 12, y);
  y += 8;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 24;

  c.font = 'bold 15px Cascadia Code, Consolas, monospace';
  c.fillText(`MODE: ${dmm.mode || 'AUTO'}`, 12, y);
  y += 56;

  const val = `${dmm.val || '--'} ${dmm.unit || ''}`.trim();
  c.font = 'bold 42px Cascadia Code, Consolas, monospace';
  c.textAlign = 'center';
  c.fillText(val, VW / 2, y);
  c.textAlign = 'left';
  y += 22;

  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 24;

  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  c.fillText(`MIN: ${dmm.min || '--'}`, 12, y); y += 20;
  c.fillText(`MAX: ${dmm.max || '--'}`, 12, y); y += 20;
  c.fillText(`AVG: ${dmm.avg || '--'}`, 12, y); y += 24;

  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 20;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText((snap && snap.fwFooter) || 'FNIRSI 2C23T • Open2C23T', 12, y);
  return cvs;
}

function buildTestCanvas(widthPx = getTargetWidth()) {
  const W = widthPx;
  const s = W / 384;
  const H = Math.round(210 * s);
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const c = cvs.getContext('2d');
  c.scale(s, s);
  const VW = 384;

  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, VW, 210);
  c.fillStyle = '#000000';
  c.strokeStyle = '#000000';
  c.lineWidth = 2;
  c.strokeRect(8, 8, VW - 16, 194);

  c.textAlign = 'center';
  c.font = 'bold 20px Cascadia Code, Consolas, monospace';
  c.fillText('OPEN2C23T TEST PRINT', VW / 2, 48);
  c.font = '14px Cascadia Code, Consolas, monospace';
  c.fillText(`ESC/POS OK • ${W} dots`, VW / 2, 78);
  c.fillText(formatReceiptTimestamp(), VW / 2, 102);

  c.beginPath();
  for (let x = 28; x <= VW - 28; x++) {
    const tt = ((x - 28) / (VW - 56)) * Math.PI * 4;
    const py = 148 - Math.sin(tt) * 24;
    if (x === 28) c.moveTo(x, py);
    else c.lineTo(x, py);
  }
  c.stroke();

  c.font = '12px Cascadia Code, Consolas, monospace';
  c.fillText('Universal ESC/POS Ready', VW / 2, 188);
  return cvs;
}

async function buildGalleryCanvas(snap, widthPx = getTargetWidth()) {
  const gal = snap && snap.gallery;
  if (!gal || !gal.dataUrl) return null;
  try {
    const img = await loadImage(gal.dataUrl);
    if (!img.naturalWidth || !img.naturalHeight) return null;
    const W = widthPx;
    const pad = Math.round(W * 0.03);
    const imgH = Math.round((img.naturalHeight / img.naturalWidth) * (W - pad * 2));
    const H = imgH + 64;
    const cvs = document.createElement('canvas');
    cvs.width = W;
    cvs.height = H;
    const c = cvs.getContext('2d');
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#000000';
    c.font = 'bold 14px Cascadia Code, Consolas, monospace';
    c.fillText(`2C23T  ${gal.title || 'Screenshot'}`, pad, 20);
    c.drawImage(img, pad, 28, W - pad * 2, imgH);
    c.font = '12px Cascadia Code, Consolas, monospace';
    c.fillText(formatReceiptTimestamp(), pad, H - 12);
    return cvs;
  } catch (_err) {
    return null;
  }
}

function mirrorPreview(srcCanvas) {
  const prev = document.getElementById('printerPreviewCanvas');
  if (!prev || !srcCanvas) return;
  prev.width = srcCanvas.width;
  prev.height = srcCanvas.height;
  const ctx = prev.getContext('2d');
  ctx.clearRect(0, 0, prev.width, prev.height);
  ctx.drawImage(srcCanvas, 0, 0);
}

async function updatePreview() {
  const snap = await fetchSnapshot();
  const effectiveKind = lastKind || (snap && snap.tab) || 'dmm';
  if (effectiveKind === 'gallery') {
    const c = await buildGalleryCanvas(snap);
    if (c) {
      mirrorPreview(c);
    } else {
      mirrorPreview(buildDmmCanvas(snap));
    }
  } else if (effectiveKind === 'scope') {
    mirrorPreview(await buildScopeCanvas(snap));
  } else if (effectiveKind === 'test') {
    mirrorPreview(buildTestCanvas());
  } else {
    mirrorPreview(buildDmmCanvas(snap));
  }
}

function setMode(mode) {
  currentPrinterMode = mode === 'thermal' ? 'thermal' : 'system';
  localStorage.setItem(PRINTER_MODE_KEY, currentPrinterMode);

  const isThermal = currentPrinterMode === 'thermal';
  document.getElementById('printerSystemSection').hidden = isThermal;
  document.getElementById('printerThermalSection').hidden = !isThermal;
  document.getElementById('btnPrinterModeSystem').classList.toggle('active', !isThermal);
  document.getElementById('btnPrinterModeThermal').classList.toggle('active', isThermal);
  document.getElementById('btnPrintTestReceipt').hidden = !isThermal;
  setStatus('');
  if (isThermal) {
    refreshPorts();
  }
  updatePreview();
}

async function refreshPorts() {
  const sel = document.getElementById('selPrinterPort');
  if (!sel || !window.api || !window.api.listPrinterPorts) return;
  try {
    const res = await window.api.listPrinterPorts();
    sel.innerHTML = '';
    const saved = localStorage.getItem(PRINTER_PORT_KEY) || '';
    if (!res || !res.ok || !res.ports || res.ports.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = t('printer.no_ports');
      sel.appendChild(opt);
      return;
    }
    res.ports.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.path;
      opt.textContent = p.label;
      sel.appendChild(opt);
    });
    if (saved && res.ports.some((p) => p.path === saved)) {
      sel.value = saved;
    } else {
      const bt = res.ports.find((p) => p.isBluetooth || /bluetooth|seriell|serial/i.test(p.label));
      if (bt) sel.value = bt.path;
    }
  } catch (err) {
    setStatus((err && err.message) || 'Port scan error', true);
  }
}

async function runPrint(kind) {
  if (isPrinting) return;
  isPrinting = true;
  setPrintButtonsDisabled(true);
  try {
    lastKind = kind;
    const snap = await fetchSnapshot();
    let cvs = null;
    let dither = 'threshold';
    let title = 'Open2C23T Lab Report';

    if (kind === 'test') {
      cvs = buildTestCanvas();
      title = 'Open2C23T Test Print';
    } else if (kind === 'scope') {
      cvs = await buildScopeCanvas(snap);
      title = 'Open2C23T Oscilloscope Report';
    } else if (kind === 'gallery') {
      cvs = await buildGalleryCanvas(snap);
      dither = 'floyd-steinberg';
      title = 'Open2C23T Screenshot';
    } else {
      cvs = buildDmmCanvas(snap);
      title = 'Open2C23T Multimeter Report';
    }

    if (!cvs) {
      setStatus(t('printer.no_screenshot'), true);
      return;
    }
    mirrorPreview(cvs);

    if (currentPrinterMode === 'system') {
      const res = await window.api.systemPrintReport({
        title,
        dataUrl: cvs.toDataURL('image/png')
      });
      if (res && res.ok) {
        setStatus(t('printer.system_done'), false);
      } else if (res && res.error && res.error !== 'cancelled') {
        setStatus(res.error, true);
      }
      return;
    }

    const port = document.getElementById('selPrinterPort')?.value || '';
    const density = Number(document.getElementById('selPrinterDensity')?.value ?? 1);
    if (!port) {
      setStatus(t('printer.no_port_selected'), true);
      return;
    }
    localStorage.setItem(PRINTER_PORT_KEY, port);
    localStorage.setItem(PRINTER_DENSITY_KEY, String(density));
    setStatus(t('printer.printing', { port }));

    const ctx = cvs.getContext('2d');
    const imgData = ctx.getImageData(0, 0, cvs.width, cvs.height);
    const res = await window.api.printThermalRgba({
      port,
      width: cvs.width,
      height: cvs.height,
      density,
      feedLines: 8,
      dither,
      rgbaBase64: rgbaToBase64(imgData.data)
    });

    if (res && res.ok) {
      setStatus(t('printer.done', { bytes: res.bytes }), false);
    } else {
      setStatus((res && res.error) || 'Print error', true);
    }
  } catch (err) {
    setStatus((err && err.message) || 'Print error', true);
  } finally {
    isPrinting = false;
    setPrintButtonsDisabled(false);
  }
}

document.getElementById('btnPrinterModeSystem')?.addEventListener('click', () => setMode('system'));
document.getElementById('btnPrinterModeThermal')?.addEventListener('click', () => setMode('thermal'));
document.getElementById('btnRefreshPrinterPorts')?.addEventListener('click', () => refreshPorts());
document.getElementById('btnOpenBtSettings')?.addEventListener('click', () => {
  if (window.api && window.api.openBluetoothSettings) window.api.openBluetoothSettings();
});
document.getElementById('selPrinterPort')?.addEventListener('change', (e) => {
  if (e.target.value) localStorage.setItem(PRINTER_PORT_KEY, e.target.value);
});
document.getElementById('selPrinterDensity')?.addEventListener('change', (e) => {
  localStorage.setItem(PRINTER_DENSITY_KEY, e.target.value);
});
document.getElementById('selPrinterWidth')?.addEventListener('change', (e) => {
  localStorage.setItem(PRINTER_WIDTH_KEY, e.target.value);
  updatePreview();
});
document.getElementById('btnPrintTestReceipt')?.addEventListener('click', () => runPrint('test'));
document.getElementById('btnPrintScopeReceipt')?.addEventListener('click', () => runPrint('scope'));
document.getElementById('btnPrintDmmReceipt')?.addEventListener('click', () => runPrint('dmm'));
document.getElementById('btnPrintGalleryReceipt')?.addEventListener('click', () => runPrint('gallery'));

if (window.api && window.api.onPrinterSetKind) {
  window.api.onPrinterSetKind((kind) => {
    lastKind = kind || '';
    updatePreview();
  });
}

(async function init() {
  document.getElementById('selPrinterDensity').value = localStorage.getItem(PRINTER_DENSITY_KEY) || '1';
  document.getElementById('selPrinterWidth').value = localStorage.getItem(PRINTER_WIDTH_KEY) || '384';
  await fetchSnapshot();
  I18nCore.applyTranslations(document, t);
  document.title = `Open2C23T – ${t('printer.title')}`;
  setMode(currentPrinterMode);
  await refreshPorts();
})();
