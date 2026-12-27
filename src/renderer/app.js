// FNIRSI 2C23T Studio - Core Application Logic

// i18n: German is the source language; the saved choice, then the system locale, picks the start language.
const LANGUAGES = ['de', 'fr', 'en'];
const DATE_LOCALES = { de: 'de-DE', fr: 'fr-FR', en: 'en-GB' };
const translator = I18nCore.createTranslator(
  I18nLocales,
  I18nCore.resolveLanguage(localStorage.getItem('language'), navigator.language, LANGUAGES)
);
const t = translator.t;

let currentDeviceStatus = null;
let isLiveSerialConnected = false;
let liveSerialPort = null;
let liveFirmwareVersion = null;
let liveHardwareRev = null;
let liveUpdateState = null;
let fwSelectedPath = null;
let fwValidation = null;
let fwPhase = 'idle';
let fwPollTimer = null;
let fwTimeoutTimer = null;
let fwBootloaderGraceTimer = null;
let fwSawActiveUpdate = false;
let fwSawDisconnect = false;
let fwUpdInFlight = false;
let fwUpdSentAt = 0;
let fwLastErrorText = '';
let fwDoneVer = null;
let serialProbeTimers = [];
let scopeRunning = true;
let liveScopeWave1 = null;
let liveScopeWave2 = null;
let lastScopeWaveTime = 0;
let liveScopeMeta = {
  tb: '1ms',
  v1: '1V',
  v2: '1V',
  f1: 0,
  vpp1: 0,
  f2: 0,
  vpp2: 0,
  running: true,
  ch1En: true,
  ch2En: true
};
let activeWavePreset = 'sine';
let wavePoints = 64;
let maxMv = 2500;
let customPoints = [];
let isDrawingWave = false;

// DOM Elements
const statusPill = document.getElementById('statusPill');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const metaHw = document.getElementById('metaHw');
const metaDrive = document.getElementById('metaDrive');
const btnRefresh = document.getElementById('btnRefresh');
const btnOpenExplorer = document.getElementById('btnOpenExplorer');

// Tabs & Navigation
const navItems = document.querySelectorAll('.nav-item');
const tabPanels = document.querySelectorAll('.tab-panel');
const instrumentButtons = document.querySelectorAll('.btn-instrument');

// Toast
const toast = document.getElementById('toast');
function showToast(msg, duration = 3000) {
  toast.innerText = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

// 3-in-1 Instrument & Tab Switching
function switchTab(target) {
  navItems.forEach(n => {
    n.classList.toggle('active', n.dataset.tab === target);
  });
  instrumentButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === target);
  });
  tabPanels.forEach(p => {
    p.classList.toggle('active', p.id === `tab-${target}`);
  });

  if (target === 'gallery') loadScreenshots();
  if (target === 'dmm') renderDmmCanvas();
  if (typeof updateMiniDevicePanel === 'function') updateMiniDevicePanel();
}

let deviceModeKnown = false;

// Ask the device to follow the tab the user picked (firmware: MODE:SCOPE|DMM|GEN)
const DEVICE_MODE_BY_TAB = { dmm: 'DMM', scope: 'SCOPE', generator: 'GEN' };
let pendingMode = null;
let pendingTimer = null;

// The device answers every switch with $MODE; if that answer does not come, send the command again (twice at most).
function sendModeCommand(mode, attempt) {
  window.api.sendDmmCommand('MODE:' + mode);
  clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    if (pendingMode !== mode) return;
    if (attempt >= 2) { pendingMode = null; return; }
    sendModeCommand(mode, attempt + 1);
  }, 1500);
}

function requestDeviceMode(tab) {
  const mode = DEVICE_MODE_BY_TAB[tab];
  if (mode && isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    pendingMode = mode;
    sendModeCommand(mode, 0);
    deviceModeKnown = true; // from now on only the device's $MODE answer moves the tab, not stray data frames
  }
}
function onTabClick(tab) {
  switchTab(tab);
  requestDeviceMode(tab);
}

navItems.forEach(item => {
  item.addEventListener('click', () => onTabClick(item.dataset.tab));
});

instrumentButtons.forEach(btn => {
  btn.addEventListener('click', () => onTabClick(btn.dataset.tab));
});

// Refresh button
btnRefresh.addEventListener('click', async () => {
  showToast(t('toast.scanning'));
  const status = await window.api.getStatus();
  updateDeviceUI(status);
  if (typeof refreshSerialPortList === 'function') refreshSerialPortList();
});

btnOpenExplorer.addEventListener('click', async () => {
  if (currentDeviceStatus && currentDeviceStatus.driveLetter) {
    await window.api.openInExplorer(currentDeviceStatus.driveLetter);
  } else {
    showToast(t('toast.no_drive'));
  }
});

// Update Device Status in Header
function updateDeviceUI(status) {
  currentDeviceStatus = status;
  statusPill.className = 'status-pill';
  const verLabel = liveFirmwareVersion ? `OpenScope ${liveFirmwareVersion}` : null;
  const hwLabel = liveHardwareRev ? `HW: ${liveHardwareRev}` : null;

  if (!status || !status.connected) {
    if (isLiveSerialConnected) {
      statusPill.classList.add('online');
      statusText.innerText = verLabel || (liveSerialPort ? `OpenScope (${liveSerialPort})` : t('status.connected'));
      metaHw.innerText = hwLabel || 'USB-CDC Live';
      metaDrive.innerText = t('header.drive_none');
    } else {
      statusPill.classList.add('offline');
      statusText.innerText = t('status.none');
      metaHw.innerText = 'HW: --';
      metaDrive.innerText = t('header.drive_none');
    }
    return;
  }

  if (status.mode === 'BOOTLOADER') {
    statusPill.classList.add('bootloader');
    statusText.innerText = t('status.bootloader');
    metaHw.innerText = 'IAP Bootloader';
    metaDrive.innerText = t('header.drive', { drive: status.driveLetter });
  } else {
    statusPill.classList.add('online');
    statusText.innerText = verLabel || status.firmwareVersion || t('status.connected');
    metaHw.innerText = hwLabel || status.hwVersion;
    metaDrive.innerText = t('header.drive', { drive: status.driveLetter });

    if (status.bootloaderCrc) {
      const crcEl = document.getElementById('valBootloaderCrc');
      if (crcEl) crcEl.innerText = status.bootloaderCrc;
    }
  }
  if (typeof refreshFwModalDeviceInfo === 'function') {
    refreshFwModalDeviceInfo();
  }
}

// Initial status fetch & listener
window.api.getStatus().then(updateDeviceUI);
window.api.onStatusChange(updateDeviceUI);

// ==========================================
// 0. DIGITAL-MULTIMETER & DATENLOGGER (DMM)
// ==========================================
let dmmMode = 'DCV';
let dmmUnit = 'V';
let dmmSubtype = 'DC';
let dmmHold = false;
let dmmRel = false;
let dmmRelBaseline = 0;
let dmmAuto = true;
let dmmBuzzerEnabled = true;
let dmmLoggerRunning = true;
let dmmLogRate = 250;
let dmmTimeWindow = 60; // seconds

let dmmHistory = [];
let dmmStats = { min: null, max: null, count: 0, sum: 0 };
let dmmLogCounter = 0;
let dmmLogTimer = null;

// Audio Buzzer for Continuity (Web Audio API)
let audioCtx = null;
let buzzerOsc = null;
let hwBeepStreamSeen = false;
let hwBeepActive = false;
let dmmAlertInBand = false;

function playBuzzer(freq = 2400) {
  if (!dmmBuzzerEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    if (buzzerOsc) return;

    buzzerOsc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    buzzerOsc.type = 'sine';
    buzzerOsc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    buzzerOsc.connect(gain);
    gain.connect(audioCtx.destination);
    buzzerOsc.start();
  } catch (e) {}
}

function stopBuzzer() {
  if (buzzerOsc) {
    try {
      buzzerOsc.stop();
      buzzerOsc.disconnect();
    } catch(e) {}
    buzzerOsc = null;
  }
}

// DMM value alert (checkbox + target + tolerance, see dmm_alert.js)
const chkDmmAlert = document.getElementById('chkDmmAlert');
const inpDmmAlertTarget = document.getElementById('inpDmmAlertTarget');
const inpDmmAlertTol = document.getElementById('inpDmmAlertTol');
const lblDmmAlertUnit = document.getElementById('lblDmmAlertUnit');
const lblDmmAlertState = document.getElementById('lblDmmAlertState');

if (lblDmmAlertUnit) lblDmmAlertUnit.innerText = dmmUnit;

function setDmmAlertState(inBand) {
  dmmAlertInBand = !!inBand;
  if (lblDmmAlertState) {
    lblDmmAlertState.classList.toggle('in-band', inBand);
    lblDmmAlertState.innerText = inBand ? t('dmm.alert_in_band') : '';
  }
  document.getElementById('dmmValue')?.classList.toggle('dmm-in-band', inBand);
}

function isDmmAlertActive(value) {
  if (!chkDmmAlert || !chkDmmAlert.checked) {
    setDmmAlertState(false);
    return false;
  }
  const inBand = DmmAlert.inBand(value, DmmAlert.parseNumber(inpDmmAlertTarget.value), DmmAlert.parseNumber(inpDmmAlertTol.value));
  setDmmAlertState(inBand);
  return inBand;
}

chkDmmAlert?.addEventListener('change', () => {
  if (!chkDmmAlert.checked) {
    stopBuzzer();
    setDmmAlertState(false);
  } else if (DmmAlert.parseNumber(inpDmmAlertTarget.value) === null || DmmAlert.parseNumber(inpDmmAlertTol.value) === null) {
    showToast(t('dmm.alert_hint'));
  }
});

// DOM Elements for DMM
const dmmValueEl = document.getElementById('dmmValue');
const dmmSignEl = document.getElementById('dmmSign');
const dmmUnitEl = document.getElementById('dmmUnit');
const dmmBargraphFill = document.getElementById('dmmBargraphFill');
const dmmClockEl = document.getElementById('dmmClock');

const dmmStatMinEl = document.getElementById('dmmStatMin');
const dmmStatMaxEl = document.getElementById('dmmStatMax');
const dmmStatAvgEl = document.getElementById('dmmStatAvg');
const dmmStatRelEl = document.getElementById('dmmStatRel');

const tagDmmSubtype = document.getElementById('tagDmmSubtype');
const tagDmmAuto = document.getElementById('tagDmmAuto');
const tagDmmHold = document.getElementById('tagDmmHold');
const tagDmmRel = document.getElementById('tagDmmRel');
const tagDmmBuzzer = document.getElementById('tagDmmBuzzer');

const btnDmmHold = document.getElementById('btnDmmHold');
const btnDmmRel = document.getElementById('btnDmmRel');
const btnDmmRange = document.getElementById('btnDmmRange');
const btnDmmResetStats = document.getElementById('btnDmmResetStats');
const btnDmmBuzzer = document.getElementById('btnDmmBuzzer');

const rngDmmSim = document.getElementById('rngDmmSim');
const lblSimValue = document.getElementById('lblSimValue');
const btnDmmRun = document.getElementById('btnDmmRun');
const btnDmmExportCsv = document.getElementById('btnDmmExportCsv');
const btnDmmClearLogger = document.getElementById('btnDmmClearLogger');

const selDmmRate = document.getElementById('selDmmRate');
const selDmmWindow = document.getElementById('selDmmWindow');
const dmmCanvas = document.getElementById('dmmCanvas');
const dmmCtx = dmmCanvas ? dmmCanvas.getContext('2d') : null;
const dmmTableBody = document.getElementById('dmmTableBody');
const lblLogCount = document.getElementById('lblLogCount');

// Reset Statistics
function resetDmmStats() {
  dmmStats = { min: null, max: null, count: 0, sum: 0 };
  if (dmmStatMinEl) dmmStatMinEl.innerText = '--';
  if (dmmStatMaxEl) dmmStatMaxEl.innerText = '--';
  if (dmmStatAvgEl) dmmStatAvgEl.innerText = '--';
  if (dmmStatRelEl) dmmStatRelEl.innerText = '0.000';
}

function setDmmHold(active, { notify = true } = {}) {
  dmmHold = !!active;
  btnDmmHold?.classList.toggle('active', dmmHold);
  tagDmmHold?.classList.toggle('active', dmmHold);
  if (notify) showToast(t(dmmHold ? 'toast.hold_on' : 'toast.hold_off'));
}

function setDmmRel(active, baseline = 0, { notify = true } = {}) {
  dmmRel = !!active;
  const numBase = Number(baseline);
  dmmRelBaseline = dmmRel && Number.isFinite(numBase) ? numBase : 0;
  btnDmmRel?.classList.toggle('active', dmmRel);
  tagDmmRel?.classList.toggle('active', dmmRel);
  if (dmmStatRelEl) dmmStatRelEl.innerText = '0.000';
  if (notify) {
    showToast(dmmRel ? t('toast.rel_on', { value: dmmRelBaseline, unit: dmmUnit }) : t('toast.rel_off'));
  }
}

function setDmmAutoRange(isAuto) {
  dmmAuto = !!isAuto;
  tagDmmAuto?.classList.toggle('active', dmmAuto);
  renderDmmRange();
  btnDmmRange?.classList.toggle('active', !dmmAuto);
}

function setDmmBuzzerEnabled(enabled, { notify = true } = {}) {
  dmmBuzzerEnabled = !!enabled;
  btnDmmBuzzer?.classList.toggle('active', dmmBuzzerEnabled);
  tagDmmBuzzer?.classList.toggle('active', dmmBuzzerEnabled);
  if (btnDmmBuzzer) btnDmmBuzzer.innerText = dmmBuzzerEnabled ? 'BUZZER ON' : 'BUZZER OFF';
  if (!dmmBuzzerEnabled) stopBuzzer();
  if (notify) showToast(t(dmmBuzzerEnabled ? 'toast.buzzer_on' : 'toast.buzzer_off'));
}

function triggerDmmStatsReset({ notify = true } = {}) {
  resetDmmStats();
  if (notify) showToast(t('toast.stats_reset'));
}

// Mode Selection Buttons
document.querySelectorAll('.btn-dmm-mode').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.btn-dmm-mode').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const cmdMode = btn.dataset.mode;
    dmmMode = cmdMode;
    if (cmdMode === 'TEMPF') {
      dmmTempScale = 'F';
      localStorage.setItem('dmmTempScale', 'F');
    } else if (cmdMode === 'TEMP') {
      dmmTempScale = 'C';
      localStorage.setItem('dmmTempScale', 'C');
    }
    dmmUnit = btn.dataset.unit;
    dmmSubtype = btn.dataset.subtype;

    if (tagDmmSubtype) tagDmmSubtype.innerText = dmmSubtype;
    if (dmmUnitEl) dmmUnitEl.innerText = dmmUnit;
    if (lblDmmAlertUnit) lblDmmAlertUnit.innerText = dmmUnit;

    setDmmHold(false, { notify: false });
    setDmmRel(false, 0, { notify: false });
    resetDmmStats();
    stopBuzzer();

    // Synchronize mode change to physical 2C23T hardware
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand('MODE:' + cmdMode);
    }

    updateDmmReading();
  });
});

// Softkeys
btnDmmHold?.addEventListener('click', () => {
  const nextHold = !dmmHold;
  setDmmHold(nextHold, { notify: true });
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand('DMM:HOLD:' + (nextHold ? '1' : '0') + '\n');
  }
});

btnDmmRel?.addEventListener('click', () => {
  const nextRel = !dmmRel;
  const baseline = nextRel ? (parseFloat(((dmmSignEl && dmmSignEl.innerText) || '') + ((dmmValueEl && dmmValueEl.innerText) || '')) || 0) : 0;
  setDmmRel(nextRel, baseline, { notify: true });
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand('DMM:REL:' + (nextRel ? '1' : '0') + '\n');
  }
});

function renderDmmRange() {
  if (btnDmmRange) btnDmmRange.innerText = t(dmmAuto ? 'dmm.range_auto' : 'dmm.range_man');
}

btnDmmRange?.addEventListener('click', () => {
  setDmmAutoRange(!dmmAuto);
});

btnDmmResetStats?.addEventListener('click', () => {
  triggerDmmStatsReset({ notify: true });
});

btnDmmBuzzer?.addEventListener('click', () => {
  setDmmBuzzerEnabled(!dmmBuzzerEnabled, { notify: true });
});

// Logger Controls
btnDmmRun?.addEventListener('click', () => {
  dmmLoggerRunning = !dmmLoggerRunning;
  btnDmmRun.innerText = dmmLoggerRunning ? 'LOGGER: STOP' : 'LOGGER: START';
  btnDmmRun.style.color = dmmLoggerRunning ? '' : '#10b981';
  showToast(t(dmmLoggerRunning ? 'toast.logger_resumed' : 'toast.logger_paused'));
});

btnDmmClearLogger?.addEventListener('click', () => {
  dmmHistory = [];
  dmmLogCounter = 0;
  if (dmmTableBody) dmmTableBody.innerHTML = '';
  if (lblLogCount) lblLogCount.innerText = '0';
  triggerDmmStatsReset({ notify: false });
  renderDmmCanvas();
  showToast(t('toast.logger_cleared'));
});

selDmmRate?.addEventListener('change', (e) => {
  dmmLogRate = parseInt(e.target.value, 10);
  restartDmmLogLoop();
});

selDmmWindow?.addEventListener('change', (e) => {
  dmmTimeWindow = parseInt(e.target.value, 10);
  renderDmmCanvas();
});

// CSV Export
btnDmmExportCsv?.addEventListener('click', async () => {
  if (dmmHistory.length === 0) {
    showToast(t('toast.no_export'));
    return;
  }

  let csv = 'Nr;Zeitstempel;Messbereich;Messwert;Einheit;Status\r\n';
  dmmHistory.forEach((item, idx) => {
    csv += `${idx + 1};${item.timeStr};${item.mode};${item.value.toFixed(4).replace('.', ',')};${item.unit};${item.status}\r\n`;
  });

  const filename = `DMM_Messung_${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  const res = await window.api.saveCsv(filename, csv);
  if (res && res.success) {
    showToast(t('toast.csv_saved', { path: res.filePath }));
  }
});

// Hardware Status and Elements
const btnDmmSerialConnect = document.getElementById("btnDmmSerialConnect");
const tagDmmLive = document.getElementById("tagDmmLive");
const boxDmmLiveStatus = document.getElementById("boxDmmLiveStatus");
const lblDmmHwPort = document.getElementById("lblDmmHwPort");
const lblDmmHwMsg = document.getElementById("lblDmmHwMsg");

let serialPort = null;
let serialReader = null;
let serialUiShown = false;
let dmmTempScale = localStorage.getItem('dmmTempScale') === 'F' ? 'F' : 'C';
let lastRawDmmLine = null;
// Apply Reading to OLED UI, Stats & Logger
function applyDmmReadingToUi(reading) {
  const now = new Date();
  if (dmmClockEl) dmmClockEl.innerText = now.toTimeString().split(' ')[0];

  if (!dmmHold) {
    if (dmmSignEl) dmmSignEl.innerText = reading.sign || '';
    if (dmmValueEl) dmmValueEl.innerText = reading.formatted;
    if (dmmBargraphFill) dmmBargraphFill.style.width = `${Math.min(100, Math.max(0, reading.barPercent))}%`;

    // Compute stats
    if (DmmTelemetry.shouldRecordReading(reading)) {
      const num = reading.val;
      if (dmmStats.min === null || num < dmmStats.min) dmmStats.min = num;
      if (dmmStats.max === null || num > dmmStats.max) dmmStats.max = num;
      dmmStats.count++;
      dmmStats.sum += num;

      if (dmmStatMinEl) dmmStatMinEl.innerText = dmmStats.min.toFixed(3);
      if (dmmStatMaxEl) dmmStatMaxEl.innerText = dmmStats.max.toFixed(3);
      if (dmmStatAvgEl) dmmStatAvgEl.innerText = (dmmStats.sum / dmmStats.count).toFixed(3);

      if (dmmRel && dmmStatRelEl) {
        const signedNum = reading.sign === '-' ? -num : num;
        const delta = signedNum - dmmRelBaseline;
        dmmStatRelEl.innerText = (delta >= 0 ? '+' : '') + delta.toFixed(3);
      }
    }
  }

  // Push to Logger if active
  if (dmmLoggerRunning && !dmmHold && !reading.placeholder) {
    dmmLogCounter++;
    const entry = {
      id: dmmLogCounter,
      time: now.getTime(),
      timeStr: now.toLocaleTimeString() + '.' + String(now.getMilliseconds()).padStart(3, '0'),
      mode: dmmMode,
      value: reading.val,
      displayStr: reading.formatted,
      unit: dmmUnit,
      status: reading.status
    };

    dmmHistory.push(entry);

    const maxEntries = 2000;
    if (dmmHistory.length > maxEntries) {
      dmmHistory.shift();
    }

    if (lblLogCount) lblLogCount.innerText = dmmHistory.length;

    // Add row to table (prepend latest)
    if (dmmTableBody) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${entry.id}</td>
        <td>${entry.timeStr}</td>
        <td>${entry.mode}</td>
        <td class="val-cyan">${entry.displayStr}</td>
        <td>${entry.unit}</td>
        <td><span class="badge" style="font-size:10px; padding:1px 5px;">${entry.status}</span></td>
      `;
      dmmTableBody.insertBefore(tr, dmmTableBody.firstChild);
      if (dmmTableBody.children.length > 100) {
        dmmTableBody.removeChild(dmmTableBody.lastChild);
      }
    }

    renderDmmCanvas();
  }
}

// Update DMM UI & Logger (Simulation Loop)
function updateDmmReading() {
  if (isLiveSerialConnected || typeof calculateDmmValue !== 'function') return;
  const reading = calculateDmmValue();
  applyDmmReadingToUi(reading);
}

// Render Real-time Trend Canvas
function renderDmmCanvas() {
  if (!dmmCanvas || !dmmCtx) return;
  const w = dmmCanvas.width;
  const h = dmmCanvas.height;

  // Clear Background
  dmmCtx.fillStyle = '#050813';
  dmmCtx.fillRect(0, 0, w, h);

  // Draw Grid
  dmmCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  dmmCtx.lineWidth = 1;

  for (let x = 0; x < w; x += 50) {
    dmmCtx.beginPath();
    dmmCtx.moveTo(x, 0);
    dmmCtx.lineTo(x, h);
    dmmCtx.stroke();
  }

  for (let y = 0; y < h; y += 40) {
    dmmCtx.beginPath();
    dmmCtx.moveTo(0, y);
    dmmCtx.lineTo(w, y);
    dmmCtx.stroke();
  }

  if (dmmHistory.length < 2) {
    dmmCtx.fillStyle = "#64748b";
    dmmCtx.font = "13px \"Cascadia Code\", Consolas, monospace";
    dmmCtx.textAlign = "center";
    if (isLiveSerialConnected) {
      dmmCtx.fillText(t('canvas.waiting'), w / 2, h / 2);
    } else {
      dmmCtx.fillText(t('canvas.no_live'), w / 2, h / 2);
    }
    dmmCtx.textAlign = "left";
    return;
  }

  // Filter history to current time window
  const now = Date.now();
  const windowMs = dmmTimeWindow * 1000;
  const visible = dmmHistory.filter(pt => (now - pt.time) <= windowMs);

  if (visible.length < 2) return;

  // Determine min & max for auto-scaling
  let minVal = Infinity;
  let maxVal = -Infinity;
  visible.forEach(pt => {
    if (pt.value < minVal) minVal = pt.value;
    if (pt.value > maxVal) maxVal = pt.value;
  });

  const range = maxVal - minVal;
  const pad = range === 0 ? 1 : range * 0.15;
  const plotMin = minVal - pad;
  const plotMax = maxVal + pad;
  const plotRange = plotMax - plotMin;

  // Labels
  dmmCtx.fillStyle = '#64748b';
  dmmCtx.font = '10px "Cascadia Code", Consolas, monospace';
  dmmCtx.fillText(`Max: ${maxVal.toFixed(3)} ${dmmUnit}`, 10, 16);
  dmmCtx.fillText(`Min: ${minVal.toFixed(3)} ${dmmUnit}`, 10, h - 8);

  // Path
  dmmCtx.beginPath();
  visible.forEach((pt, idx) => {
    const timeDelta = now - pt.time;
    const x = w - (timeDelta / windowMs) * (w - 40);
    const y = h - ((pt.value - plotMin) / plotRange) * (h - 40) - 20;

    if (idx === 0) dmmCtx.moveTo(x, y);
    else dmmCtx.lineTo(x, y);
  });

  // Glowing line
  dmmCtx.strokeStyle = '#00f2fe';
  dmmCtx.lineWidth = 2.2;
  dmmCtx.shadowColor = 'rgba(0, 242, 254, 0.7)';
  dmmCtx.shadowBlur = 10;
  dmmCtx.stroke();

  // Gradient fill area
  const lastX = w;
  const firstPtTime = now - visible[0].time;
  const firstX = w - (firstPtTime / windowMs) * (w - 40);

  dmmCtx.lineTo(lastX, h);
  dmmCtx.lineTo(firstX, h);
  dmmCtx.closePath();

  const grad = dmmCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(0, 242, 254, 0.25)');
  grad.addColorStop(1, 'rgba(0, 242, 254, 0.0)');
  dmmCtx.fillStyle = grad;
  dmmCtx.fill();

  dmmCtx.shadowBlur = 0;

  // Current point glow dot
  const latest = visible[visible.length - 1];
  const curY = h - ((latest.value - plotMin) / plotRange) * (h - 40) - 20;
  dmmCtx.beginPath();
  dmmCtx.arc(w - 10, curY, 4, 0, Math.PI * 2);
  dmmCtx.fillStyle = '#fb923c';
  dmmCtx.shadowColor = 'rgba(251, 146, 60, 0.8)';
  dmmCtx.shadowBlur = 8;
  dmmCtx.fill();
  dmmCtx.shadowBlur = 0;
}

// Realtime Timer loop for DMM
function restartDmmLogLoop() {
  if (dmmLogTimer) clearInterval(dmmLogTimer);
  dmmLogTimer = setInterval(updateDmmReading, dmmLogRate);
}
restartDmmLogLoop();

// Listener on simulation range slider
rngDmmSim?.addEventListener('input', updateDmmReading);

// ==========================================
// 0.1 LIVE USB-CDC SERIAL TELEMETRY STREAM
// ==========================================

function clearSerialProbeTimers() {
  serialProbeTimers.forEach(clearTimeout);
  serialProbeTimers = [];
}

function updateSerialConnectionUI(connected, port) {
  const becameConnected = !!connected && !isLiveSerialConnected;
  isLiveSerialConnected = connected;
  document.body.classList.toggle('live-link', !!connected);
  liveSerialPort = port;
  if (!connected) {
    clearSerialProbeTimers();
    deviceModeKnown = false;
    liveFirmwareVersion = null;
    liveHardwareRev = null;
    liveUpdateState = null;
    hwBeepStreamSeen = false;
    hwBeepActive = false;
    stopBuzzer();
    setDmmAlertState(false);
  }
  serialUiShown = true;
  if (connected) {
    if (tagDmmLive) {
      tagDmmLive.innerText = 'LIVE USB';
      tagDmmLive.style.borderColor = '#10b981';
      tagDmmLive.style.color = '#10b981';
      tagDmmLive.style.background = 'rgba(16, 185, 129, 0.15)';
    }
    if (btnDmmSerialConnect) {
      btnDmmSerialConnect.innerText = t('dmm.reconnect');
      btnDmmSerialConnect.style.background = 'linear-gradient(135deg, #10b981, #059669)';
      btnDmmSerialConnect.style.boxShadow = '0 0 10px rgba(16, 185, 129, 0.3)';
    }
    if (boxDmmLiveStatus) {
      boxDmmLiveStatus.style.display = 'block';
      boxDmmLiveStatus.innerText = t('dmm.live_active', { port: port || 'COM4' });
    }
    if (lblDmmHwMsg) lblDmmHwMsg.innerText = t('dmm.hw_msg_live');
    if (becameConnected && window.api && window.api.sendDmmCommand) {
      clearSerialProbeTimers();
      serialProbeTimers.push(
        setTimeout(() => {
          if (isLiveSerialConnected) window.api.sendDmmCommand('VER?\n');
        }, 250),
        setTimeout(() => {
          if (isLiveSerialConnected) window.api.sendDmmCommand('GEN:?\n');
        }, 550),
        setTimeout(() => {
          if (isLiveSerialConnected) window.api.sendDmmCommand('DMM:?\n');
        }, 750),
        setTimeout(() => {
          if (isLiveSerialConnected) window.api.sendDmmCommand('SCOPE:STATE?\n');
        }, 900)
      );
    }
  } else {
    if (tagDmmLive) {
      tagDmmLive.innerText = t('dmm.live_waiting');
      tagDmmLive.style.borderColor = '#64748b';
      tagDmmLive.style.color = '#94a3b8';
      tagDmmLive.style.background = '';
    }
    if (btnDmmSerialConnect) {
      btnDmmSerialConnect.innerText = t('dmm.connect');
      btnDmmSerialConnect.style.background = 'linear-gradient(135deg, #10b981, #059669)';
      btnDmmSerialConnect.style.boxShadow = '0 0 10px rgba(16, 185, 129, 0.3)';
    }
    if (boxDmmLiveStatus) boxDmmLiveStatus.style.display = 'none';
    if (lblDmmHwMsg) lblDmmHwMsg.innerText = t('dmm.hw_msg_waiting');
  }
  if (typeof onFwSerialStatusChange === 'function') {
    onFwSerialStatusChange(!!connected);
  }
  updateDeviceUI(currentDeviceStatus);
}

function processLiveDmmLine(line) {
  // Telemetry Format: $DMM,mode,val,unit,status
  // Example: $DMM,ACV,230.1,V,OK  or  $DMM,RES,4.72,KOHM,OK
  const parts = line.split(',');
  if (parts.length < 5) return;
  lastRawDmmLine = line;

  const modeTag = parts[1].trim().toUpperCase();
  let rawVal = parts[2].trim();
  let rawUnit = parts[3].trim().toUpperCase();
  const rawValid = parts[4].trim();
  if (typeof updateMiniDevicePanel === 'function') {
    updateMiniDevicePanel({ dmmMode: modeTag, dmmVal: rawVal, dmmUnit: rawUnit });
  }

  let detectedMode = dmmMode;
  let cleanUnit = dmmUnit || 'V';
  let subtype = dmmSubtype || 'DC';

  // 1. Direct explicit mode matching from OpenScope firmware
  switch (modeTag) {
    case 'AUTO':
      detectedMode = 'AUTO';
      subtype = 'AUTO';
      if (rawVal.toUpperCase() === 'AUTO') {
        cleanUnit = '';
      } else if (rawUnit === 'MV') {
        cleanUnit = 'mV';
      } else if (rawUnit === 'V') {
        cleanUnit = 'V';
      } else if (rawUnit.includes('OHM') || rawUnit.includes('Ω')) {
        cleanUnit = rawUnit.replace('KOHM', 'kΩ').replace('MOHM', 'MΩ').replace('OHM', 'Ω');
      } else if (rawUnit === 'DEG') {
        cleanUnit = dmmTempScale === 'F' ? '°F' : '°C';
      } else {
        cleanUnit = rawUnit;
      }
      break;
    case 'AUTO_DCV':
      detectedMode = 'AUTO';
      cleanUnit = rawUnit === 'MV' ? 'mV' : 'V';
      subtype = 'AUTO · DC';
      break;
    case 'AUTO_ACV':
      detectedMode = 'AUTO';
      cleanUnit = rawUnit === 'MV' ? 'mV' : 'V';
      subtype = 'AUTO · AC';
      break;
    case 'ACV':
      detectedMode = 'ACV';
      cleanUnit = rawUnit === 'MV' ? 'mV' : 'V';
      subtype = 'AC TRMS';
      break;
    case 'DCV':
      detectedMode = 'DCV';
      cleanUnit = rawUnit === 'MV' ? 'mV' : 'V';
      subtype = 'DC';
      break;
    case 'ACA':
      detectedMode = 'ACA';
      cleanUnit = 'A';
      subtype = 'AC TRMS';
      break;
    case 'DCA':
      detectedMode = 'DCA';
      cleanUnit = 'A';
      subtype = 'DC';
      break;
    case 'ACMA':
      detectedMode = 'ACMA';
      cleanUnit = rawUnit === 'UA' ? 'µA' : 'mA';
      subtype = 'AC TRMS';
      break;
    case 'DCMA':
      detectedMode = 'DCMA';
      cleanUnit = rawUnit === 'UA' ? 'µA' : 'mA';
      subtype = 'DC';
      break;
    case 'RES':
      detectedMode = 'RES';
      subtype = 'RES';
      cleanUnit = rawUnit.replace('KOHM', 'kΩ').replace('MOHM', 'MΩ').replace('OHM', 'Ω');
      break;
    case 'CONT':
    case 'DIODE':
      detectedMode = 'DIODE';
      subtype = (modeTag === 'CONT' || rawUnit.includes('OHM')) ? 'CONT' : 'DIODE';
      cleanUnit = rawUnit.includes('OHM')
        ? rawUnit.replace('KOHM', 'kΩ').replace('MOHM', 'MΩ').replace('OHM', 'Ω')
        : (rawUnit === 'MV' ? 'mV' : 'V');
      break;
    case 'CAP':
      detectedMode = 'CAP';
      subtype = 'CAP';
      cleanUnit = rawUnit.replace('NF', 'nF').replace('UF', 'µF').replace('PF', 'pF').replace('MF', 'mF');
      break;
    case 'TEMPF':
      detectedMode = 'TEMPF';
      dmmTempScale = 'F';
      localStorage.setItem('dmmTempScale', 'F');
      subtype = 'TEMP';
      cleanUnit = '°F';
      break;
    case 'TEMP':
      detectedMode = 'TEMP';
      subtype = 'TEMP';
      if (rawUnit === 'DEGC') {
        dmmTempScale = 'C';
        localStorage.setItem('dmmTempScale', 'C');
        cleanUnit = '°C';
      } else {
        cleanUnit = dmmTempScale === 'F' ? '°F' : '°C';
      }
      break;
    case 'LIVE':
      detectedMode = 'LIVE';
      subtype = 'LIVE';
      cleanUnit = '';
      break;
    default:
      // Fallback for legacy telemetry formats
      if (rawUnit === 'V') {
        detectedMode = (dmmMode === 'ACV' || modeTag.includes('AC')) ? 'ACV' : 'DCV';
        cleanUnit = 'V';
        subtype = detectedMode === 'ACV' ? 'AC TRMS' : 'DC';
      } else if (rawUnit === 'MV') {
        detectedMode = (dmmMode === 'ACV' || modeTag.includes('AC')) ? 'ACV' : 'DCV';
        cleanUnit = 'mV';
        subtype = detectedMode === 'ACV' ? 'AC TRMS' : 'DC';
      } else if (rawUnit === 'A') {
        detectedMode = (dmmMode === 'ACA' || modeTag.includes('AC')) ? 'ACA' : 'DCA';
        cleanUnit = 'A';
        subtype = detectedMode === 'ACA' ? 'AC TRMS' : 'DC';
      } else if (rawUnit === 'MA' || rawUnit === 'UA') {
        detectedMode = modeTag.includes('AC') ? 'ACMA' : 'DCMA';
        cleanUnit = rawUnit === 'UA' ? 'µA' : 'mA';
        subtype = detectedMode === 'ACMA' ? 'AC TRMS' : 'DC';
      } else if (rawUnit.includes('OHM') || rawUnit.includes('Ω')) {
        cleanUnit = rawUnit.replace('KOHM', 'kΩ').replace('MOHM', 'MΩ').replace('OHM', 'Ω');
        detectedMode = (dmmMode === 'DIODE' || modeTag === 'CONT') ? 'DIODE' : 'RES';
        subtype = detectedMode === 'DIODE' ? 'CONT' : 'RES';
      } else if (rawUnit.includes('F')) {
        detectedMode = 'CAP';
        cleanUnit = rawUnit.replace('NF', 'nF').replace('UF', 'µF').replace('PF', 'pF');
        subtype = 'CAP';
      } else if (rawUnit.includes('DEG') || rawUnit.includes('C')) {
        detectedMode = 'TEMP';
        cleanUnit = '°C';
        subtype = 'TEMP';
      }
      break;
  }

  // Synchronize UI active button when hardware mode changes
  const activeButtonMode = (detectedMode === 'TEMPF' || (detectedMode === 'TEMP' && dmmTempScale === 'F')) ? 'TEMPF' : detectedMode;
  if (detectedMode !== dmmMode) {
    setDmmHold(false, { notify: false });
    setDmmRel(false, 0, { notify: false });
    resetDmmStats();
  }
  if (detectedMode !== dmmMode || !document.querySelector(`.btn-dmm-mode.active[data-mode="${activeButtonMode}"]`)) {
    dmmMode = detectedMode;
    document.querySelectorAll('.btn-dmm-mode').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === activeButtonMode);
    });
  }

  dmmUnit = cleanUnit;
  dmmSubtype = subtype;
  if (dmmUnitEl) dmmUnitEl.innerText = cleanUnit;
  if (tagDmmSubtype) tagDmmSubtype.innerText = subtype;

  // Format value & sign
  let numVal = 0;
  let formatted = rawVal;
  let sign = '';
  let status = rawValid === 'OK' ? 'OK' : 'HOLD';

  if (DmmTelemetry.isPlaceholderReading(rawVal, status)) {
    if (!hwBeepActive) stopBuzzer();
    setDmmAlertState(false);
    const dmmScreenEl = document.querySelector('.dmm-screen');
    if (dmmScreenEl) dmmScreenEl.classList.remove('dmm-caution');
    applyDmmReadingToUi({
      val: 0,
      formatted: '----',
      sign: '',
      barPercent: 0,
      status,
      placeholder: true
    });
    return;
  }

  if (rawVal.startsWith('-')) {
    sign = '-';
    rawVal = rawVal.substring(1);
  }

  if (rawVal === 'OPEN' || rawVal === 'O.L' || rawVal === '0.L') {
    formatted = '0.L';
    status = 'OVERLOAD';
    numVal = 0;
    if (!hwBeepActive) stopBuzzer();
    setDmmAlertState(false);
  } else if (detectedMode === 'AUTO' && rawVal.toUpperCase() === 'AUTO') {
    formatted = 'AUTO';
    numVal = 0;
    if (!hwBeepActive) stopBuzzer();
    setDmmAlertState(false);
  } else if (detectedMode === 'LIVE' && (rawVal.toUpperCase() === 'L1UE' || rawVal.toUpperCase() === 'LIVE' || rawVal.toUpperCase() === 'IDLE' || rawVal === '')) {
    formatted = rawVal.toUpperCase() === 'IDLE' ? 'IDLE' : 'LIVE';
    numVal = 0;
    if (!hwBeepActive) stopBuzzer();
    setDmmAlertState(false);
  } else {
    numVal = parseFloat(rawVal) || 0;
    formatted = rawVal;

    if (detectedMode === 'TEMP' && rawUnit === 'DEG') {
      if (dmmTempScale === 'F') {
        const signed = (sign === '-' ? -numVal : numVal);
        const converted = signed * 9 / 5 + 32;
        const decimals = rawVal.includes('.') ? rawVal.split('.')[1].length : 0;
        sign = converted < 0 ? '-' : '';
        numVal = Math.abs(converted);
        formatted = numVal.toFixed(decimals);
      }
    }

    // Value alert: beep while the reading is inside target +/- tolerance, stop as soon as it leaves
    if (isDmmAlertActive(DmmAlert.signedValue(sign, numVal))) {
      playBuzzer(1200);
      status = 'ALERT';
    } else if (dmmMode === 'DIODE' || modeTag === 'CONT') {
      // Buzzer in continuity mode: instant $BEEP stream owns audio when available,
      // falling back to decoded $DMM frames on older firmware.
      const isContinuityHit =
        rawVal !== 'OPEN' &&
        status !== 'OVERLOAD' &&
        ((rawUnit === 'OHM' && numVal <= 50) ||
         (rawUnit === 'V' && numVal <= 0.1) ||
         (rawUnit === 'MV' && numVal <= 100));
      if (hwBeepStreamSeen) {
        if (hwBeepActive || isContinuityHit) {
          status = 'BUZZ';
        }
      } else if (isContinuityHit) {
        playBuzzer(2400);
        status = 'BUZZ';
      } else {
        stopBuzzer();
      }
    } else {
      if (!hwBeepActive) stopBuzzer();
    }
  }

  const dmmScreenEl = document.querySelector('.dmm-screen');
  if (dmmScreenEl) {
    const isCaution = (dmmMode === 'DCV' || dmmMode === 'ACV' || dmmMode === 'AUTO') && cleanUnit === 'V' && Math.abs(numVal) >= 30;
    dmmScreenEl.classList.toggle('dmm-caution', isCaution);
  }

  // Calculate bargraph fill (0 to 100%)
  const maxRef = numVal > 100 ? 500 : (numVal > 10 ? 50 : 10);
  const barPercent = Math.min(100, Math.max(0, (Math.abs(numVal) / maxRef) * 100));

  applyDmmReadingToUi({
    val: numVal,
    formatted,
    sign,
    barPercent,
    status
  });
}


// Wire up automatic Main-Process Serial IPC streaming
function updateScopeMetadataUI() {
  const btnRun = document.getElementById('btnScopeRun');
  if (btnRun) {
    scopeRunning = liveScopeMeta.running;
    btnRun.innerText = scopeRunning ? 'STOP' : 'RUN';
    btnRun.style.color = scopeRunning ? '' : '#ef4444';
  }

  const statCh1Vpp = document.getElementById('statCh1Vpp');
  const statCh1Freq = document.getElementById('statCh1Freq');
  const statCh1Vrms = document.getElementById('statCh1Vrms');
  const lblCh1Scale = document.getElementById('lblCh1Scale');

  if (statCh1Vpp) {
    const vppV = (liveScopeMeta.vpp1 / 1000).toFixed(2);
    statCh1Vpp.innerText = `${vppV} Vpp`;
    if (statCh1Vrms) statCh1Vrms.innerText = `${(vppV * 0.35355).toFixed(2)} Vrms`;
  }
  if (statCh1Freq) {
    if (liveScopeMeta.f1 >= 1000000) {
      statCh1Freq.innerText = `${(liveScopeMeta.f1 / 1000000).toFixed(3)} MHz`;
    } else if (liveScopeMeta.f1 >= 1000) {
      statCh1Freq.innerText = `${(liveScopeMeta.f1 / 1000).toFixed(2)} kHz`;
    } else {
      statCh1Freq.innerText = `${liveScopeMeta.f1} Hz`;
    }
  }
  const tbLive = ScopeMath.parseTimebaseNs(liveScopeMeta.tb);
  if (tbLive && isLiveSerialConnected) setText(document.getElementById('lblTimebase'), ScopeMath.formatTime(tbLive));
  if (lblCh1Scale && liveScopeMeta.v1) lblCh1Scale.innerText = `${liveScopeMeta.v1}/div`;

  const statCh2Vpp = document.getElementById('statCh2Vpp');
  const statCh2Freq = document.getElementById('statCh2Freq');
  const statCh2Vrms = document.getElementById('statCh2Vrms');
  const lblCh2Scale = document.getElementById('lblCh2Scale');

  if (statCh2Vpp) {
    const vppV2 = (liveScopeMeta.vpp2 / 1000).toFixed(2);
    statCh2Vpp.innerText = `${vppV2} Vpp`;
    if (statCh2Vrms) statCh2Vrms.innerText = `${(vppV2 * 0.35355).toFixed(2)} Vrms`;
  }
  if (statCh2Freq) {
    if (liveScopeMeta.f2 >= 1000000) {
      statCh2Freq.innerText = `${(liveScopeMeta.f2 / 1000000).toFixed(3)} MHz`;
    } else if (liveScopeMeta.f2 >= 1000) {
      statCh2Freq.innerText = `${(liveScopeMeta.f2 / 1000).toFixed(2)} kHz`;
    } else {
      statCh2Freq.innerText = `${liveScopeMeta.f2} Hz`;
    }
  }
  if (lblCh2Scale && liveScopeMeta.v2) lblCh2Scale.innerText = `${liveScopeMeta.v2}/div`;
}

function processLiveSerialLine(line) {
  if (!line || typeof line !== 'string') return;
  line = line.trim();

  // Tab follows the device (see tab_sync.js): $MODE always, data frames only until the mode is known
  const info = TabSync.lineInfo(line);
  const tab = TabSync.tabForLine(info, deviceModeKnown);
  if (info) deviceModeKnown = true;
  if (info && info.announced && info.mode === pendingMode) { pendingMode = null; clearTimeout(pendingTimer); }
  if (tab) switchTab(tab);
  if (line.startsWith('$MODE,')) return;

  // Firmware identity ($VER,<version>,<hw>) & in-app update status ($UPD,...)
  if (line.startsWith('$VER,')) {
    const ver = CdcMeta.parseVerLine(line);
    if (ver) {
      liveFirmwareVersion = ver.version;
      liveHardwareRev = ver.hw;
      updateDeviceUI(currentDeviceStatus);
      if (typeof onFwVerReceived === 'function') {
        onFwVerReceived(ver);
      }
    }
    return;
  }

  if (line.startsWith('$UPD,')) {
    const upd = CdcMeta.parseUpdLine(line);
    if (upd) {
      liveUpdateState = upd;
      if (typeof onFwUpdReceived === 'function') {
        onFwUpdReceived(upd);
      }
    }
    return;
  }

  // Instant hardware continuity beep event ($BEEP,1 / $BEEP,0)
  if (line.startsWith('$BEEP,')) {
    const beep = CdcMeta.parseBeepLine(line);
    if (beep) {
      hwBeepStreamSeen = true;
      hwBeepActive = beep.active;
      if (beep.active) {
        playBuzzer(2400);
      } else if (!dmmAlertInBand) {
        stopBuzzer();
      }
    }
    return;
  }

  // Hardware DMM HOLD/REL state ($DMMSTATE,<hold>,<rel>,<ref>)
  if (line.startsWith('$DMMSTATE,')) {
    const st = CdcMeta.parseDmmStateLine(line);
    if (st) {
      const prevRel = dmmRel;
      setDmmHold(st.hold, { notify: false });
      setDmmRel(st.rel, st.ref, { notify: false });
      if (st.rel !== prevRel) {
        resetDmmStats();
      }
    }
    return;
  }

  // Hardware Scope state ($SCOPESTATE,<tb>,<vdiv1>,<vdiv2>,<coup1>,<coup2>,<en1>,<en2>,<trigMode>,<trigSrc>,<trigEdge>,<trigLevel>,<run>)
  if (line.startsWith('$SCOPESTATE,')) {
    const sc = CdcMeta.parseScopeStateLine(line);
    if (sc) {
      applyHardwareScopeState(sc);
    }
    return;
  }

  // Generator State: $GEN,<run>,<freq>,<wave>,<amp>
  if (line.startsWith('$GEN,')) {
    const parts = line.split(',');
    if (parts.length >= 5) {
      const running = parts[1].trim() === '1';
      const freq = parseInt(parts[2].trim(), 10) || 1000;
      const wave = parseInt(parts[3].trim(), 10) || 0;
      const amp = parseInt(parts[4].trim(), 10) || 33;
      updateLiveGenUI(running, freq, wave, amp);
    }
    return;
  }

  // Generator Sweep & Modulation State: $GENMOD,<sweepMode>,<sweepMs>,<startHz>,<stopHz>,<fmMode>,<fmWave>,<fmHz>
  if (line.startsWith('$GENMOD,')) {
    const mod = CdcMeta.parseGenModLine(line);
    if (mod) {
      const selSweep = document.getElementById('selLiveGenSweepMode');
      const numMs = document.getElementById('numLiveGenSweepMs');
      const numStart = document.getElementById('numLiveGenSweepStart');
      const numStop = document.getElementById('numLiveGenSweepStop');
      const selFm = document.getElementById('selLiveGenFmMode');
      const selFmWave = document.getElementById('selLiveGenFmWave');
      const numFmHz = document.getElementById('numLiveGenFmFreq');
      if (selSweep) selSweep.value = String(mod.sweepMode);
      if (numMs) numMs.value = String(mod.sweepMs);
      if (numStart) numStart.value = String(mod.startHz);
      if (numStop) numStop.value = String(mod.stopHz);
      if (selFm) selFm.value = String(mod.fmMode);
      if (selFmWave) selFmWave.value = String(mod.fmWave);
      if (numFmHz) numFmHz.value = String(mod.fmHz);
    }
    return;
  }

  // Bode Plot telemetry ($BODE,START,... / $BODE,step,total,freq,gainTenths,phaseTenths / $BODE,DONE)
  if (line.startsWith('$BODE,')) {
    const b = CdcMeta.parseBodeLine(line);
    if (b) handleBodeTelemetry(b);
    return;
  }

  // Remote Screenshot response: $SHOT,OK or $SHOT,ERR
  if (line.startsWith('$SHOT,')) {
    const status = line.split(',')[1] ? line.split(',')[1].trim() : '';
    if (status === 'OK') {
      showToast(t('toast.shot_ok'));
      setTimeout(() => {
        loadScreenshots();
      }, 1000);
    } else {
      showToast(t('toast.shot_err'));
    }
    return;
  }

  // DMM telemetry
  if (line.startsWith('$DMM,')) {
    processLiveDmmLine(line);
    return;
  }

  // Scope Metadata: $SCOPE,<tb>,<v1>,<v2>,<f1>,<vpp1>,<f2>,<vpp2>,<run>,<ch1_en>,<ch2_en>
  if (line.startsWith('$SCOPE,')) {
    const parts = line.split(',');
    if (parts.length >= 11) {
      liveScopeMeta.tb = parts[1].trim();
      liveScopeMeta.v1 = parts[2].trim();
      liveScopeMeta.v2 = parts[3].trim();
      liveScopeMeta.f1 = parseInt(parts[4], 10) || 0;
      liveScopeMeta.vpp1 = parseInt(parts[5], 10) || 0;
      liveScopeMeta.f2 = parseInt(parts[6], 10) || 0;
      liveScopeMeta.vpp2 = parseInt(parts[7], 10) || 0;
      liveScopeMeta.running = parts[8] === '1';
      liveScopeMeta.ch1En = parts[9] === '1';
      liveScopeMeta.ch2En = parts[10] === '1';

      updateScopeMetadataUI();
      if (typeof updateMiniDevicePanel === 'function') updateMiniDevicePanel();
    }
    return;
  }

  // Scope Waveform: $WAVE,<ch>,<hex>
  if (line.startsWith('$WAVE,')) {
    const parts = line.split(',');
    if (parts.length >= 3) {
      const ch = parts[1].trim();
      const hex = parts[2].trim();
      const numPoints = hex.length / 2;
      const samples = new Uint8Array(numPoints);
      for (let i = 0; i < numPoints; i++) {
        samples[i] = parseInt(hex.substr(i * 2, 2), 16);
      }

      if (ch === '1') {
        liveScopeWave1 = samples;
      } else if (ch === '2') {
        liveScopeWave2 = samples;
      }
      lastScopeWaveTime = Date.now();
    }
    return;
  }
}

// Wire up automatic Main-Process Serial IPC streaming
if (window.api && window.api.onDmmLine) {
  window.api.onDmmLine((line) => {
    processLiveSerialLine(line);
  });
}
if (window.api && window.api.onDmmStatus) {
  window.api.onDmmStatus((status) => {
    updateSerialConnectionUI(status.connected, status.port);
    if (typeof refreshSerialPortList === 'function') refreshSerialPortList();
  });
}

// Raw Serial Monitor & Telemetry Inspector
const txtDmmSerialLog = document.getElementById('txtDmmSerialLog');
const chkDmmLogAutoScroll = document.getElementById('chkDmmLogAutoScroll');
const btnDmmCopyRawLog = document.getElementById('btnDmmCopyRawLog');
const btnDmmSaveRawLog = document.getElementById('btnDmmSaveRawLog');
const btnDmmClearRawLog = document.getElementById('btnDmmClearRawLog');
const inputDmmSerialCmd = document.getElementById('inputDmmSerialCmd');
const btnDmmSendSerialCmd = document.getElementById('btnDmmSendSerialCmd');

let rawSerialLogLines = [];

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function appendRawSerialLog(type, text, time) {
  if (!txtDmmSerialLog) return;
  const t = time || (new Date().toLocaleTimeString() + '.' + String(new Date().getMilliseconds()).padStart(3, '0'));
  
  let color = '#38bdf8';
  let prefix = 'INFO';
  if (type === 'rx') {
    color = '#4ade80';
    prefix = 'RX ←';
  } else if (type === 'tx') {
    color = '#facc15';
    prefix = 'TX →';
  } else if (type === 'error') {
    color = '#f87171';
    prefix = 'ERR ';
  }

  const lineHtml = `<div style="color:${color}"><span style="color:#64748b;">[${t}]</span> <strong style="color:${color}; font-weight:bold;">${prefix}</strong> ${escapeHtml(text)}</div>`;
  const plainText = `[${t}] ${prefix} ${text}`;
  
  rawSerialLogLines.push(plainText);
  if (rawSerialLogLines.length > 2000) rawSerialLogLines.shift();

  txtDmmSerialLog.insertAdjacentHTML('beforeend', lineHtml);
  if (txtDmmSerialLog.children.length > 2000) {
    txtDmmSerialLog.removeChild(txtDmmSerialLog.firstChild);
  }

  if (chkDmmLogAutoScroll && chkDmmLogAutoScroll.checked) {
    txtDmmSerialLog.scrollTop = txtDmmSerialLog.scrollHeight;
  }
}

if (window.api && window.api.onDmmLog) {
  window.api.onDmmLog((logEvent) => {
    appendRawSerialLog(logEvent.type, logEvent.text, logEvent.time);
  });
}

btnDmmSendSerialCmd?.addEventListener('click', async () => {
  const cmd = inputDmmSerialCmd.value.trim();
  if (!cmd) return;
  appendRawSerialLog('tx', cmd);
  if (window.api && window.api.sendDmmCommand) {
    const res = await window.api.sendDmmCommand(cmd);
    if (!res.success) {
      appendRawSerialLog('error', 'Senden fehlgeschlagen: ' + (res.error || 'Unbekannt'));
    }
  }
  inputDmmSerialCmd.value = '';
});

inputDmmSerialCmd?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    btnDmmSendSerialCmd?.click();
  }
});

btnDmmCopyRawLog?.addEventListener('click', () => {
  const text = rawSerialLogLines.join('\r\n');
  navigator.clipboard.writeText(text);
  showToast(t('toast.serial_copied'));
});

btnDmmClearRawLog?.addEventListener('click', () => {
  rawSerialLogLines = [];
  if (txtDmmSerialLog) txtDmmSerialLog.innerHTML = '';
  showToast(t('toast.serial_cleared'));
});

btnDmmSaveRawLog?.addEventListener('click', async () => {
  if (rawSerialLogLines.length === 0) {
    showToast(t('toast.serial_empty'));
    return;
  }
  const filename = `DMM_Serial_Log_${new Date().toISOString().replace(/[:.]/g, '-')}.log`;
  const content = rawSerialLogLines.join('\r\n');
  const res = await window.api.saveCsv(filename, content);
  if (res && res.success) {
    showToast(t('toast.serial_saved', { path: res.filePath }));
  }
});

btnDmmSerialConnect?.addEventListener('click', async () => {
  showToast(t('toast.serial_connecting'));
  if (typeof refreshSerialPortList === 'function') refreshSerialPortList();
  if (window.api && window.api.reconnectSerial) {
    await window.api.reconnectSerial();
  }
});


// ==========================================
// 1. OSZILLOSKOP SIMULATOR & LABOR
// ==========================================
const scopeCanvas = document.getElementById('scopeCanvas');
const scopeCtx = scopeCanvas.getContext('2d');
let timebaseVal = 1.0;
let ch1Scale = 1.0;
let ch2Scale = 1.0;
let genFreq = 1000;
let genWave = 'sine';
let scopePhase = 0;

document.getElementById('btnScopeRun').addEventListener('click', (e) => {
  scopeRunning = !scopeRunning;
  e.target.innerText = scopeRunning ? 'STOP' : 'RUN';
  e.target.style.color = scopeRunning ? '' : '#ef4444';
  if (window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(scopeRunning ? 'SCOPE:RUN\n' : 'SCOPE:STOP\n');
  }
});

const btnScopeAuto = document.getElementById('btnScopeAuto');
if (btnScopeAuto) {
  btnScopeAuto.addEventListener('click', () => {
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand('SCOPE:AUTO\n');
    }
  });
}

// Timebase and volts/div: on the device when linked (the label then follows its $SCOPE frames), else the simulation
const TIMEBASE_STEPS_MS = [0.1, 0.2, 0.5, 1, 2, 5, 10];
const SCALE_STEPS_V = [0.1, 0.2, 0.5, 1, 2, 5];
const lblTimebase = document.getElementById('lblTimebase');

function showSimSettings() {
  setText(lblTimebase, ScopeMath.formatTime(timebaseVal * 1e6));
  setText(document.getElementById('lblCh1Scale'), `${ch1Scale} V/div`);
  setText(document.getElementById('lblCh2Scale'), `${ch2Scale} V/div`);
}

function stepSetting(device, dir, simStep) {
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`SCOPE:${device}${dir > 0 ? '+' : '-'}\n`);
    return;
  }
  simStep(dir);
  showSimSettings();
}

[['btnTbDec', 'TB:', -1, d => { timebaseVal = ScopeMath.stepInList(TIMEBASE_STEPS_MS, timebaseVal, d); }],
 ['btnTbInc', 'TB:', 1, d => { timebaseVal = ScopeMath.stepInList(TIMEBASE_STEPS_MS, timebaseVal, d); }],
 ['btnCh1Dec', 'CH1:', -1, d => { ch1Scale = ScopeMath.stepInList(SCALE_STEPS_V, ch1Scale, d); }],
 ['btnCh1Inc', 'CH1:', 1, d => { ch1Scale = ScopeMath.stepInList(SCALE_STEPS_V, ch1Scale, d); }],
 ['btnCh2Dec', 'CH2:', -1, d => { ch2Scale = ScopeMath.stepInList(SCALE_STEPS_V, ch2Scale, d); }],
 ['btnCh2Inc', 'CH2:', 1, d => { ch2Scale = ScopeMath.stepInList(SCALE_STEPS_V, ch2Scale, d); }],
].forEach(([id, device, dir, simStep]) => {
  document.getElementById(id).addEventListener('click', () => stepSetting(device, dir, simStep));
});

showSimSettings();

// Sub-panels under the screen (captures, bus decoding, generator test): one open at a time, click again to close
document.querySelectorAll('[data-subtab]').forEach(btn => {
  btn.addEventListener('click', () => {
    const open = !btn.classList.contains('active');
    document.querySelectorAll('[data-subtab]').forEach(b => b.classList.toggle('active', open && b === btn));
    document.querySelectorAll('[data-subpane]').forEach(p => { p.hidden = !(open && p.dataset.subpane === btn.dataset.subtab); });
  });
});

document.querySelectorAll('.sig-presets button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sig-presets button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    genWave = btn.dataset.wave;
  });
});

document.getElementById('rngGenFreq').addEventListener('input', (e) => {
  genFreq = parseInt(e.target.value);
  document.getElementById('lblGenFreq').innerText = genFreq >= 1000 ? `${(genFreq/1000).toFixed(1)} kHz` : `${genFreq} Hz`;
});

// Cursors (positions in divisions: x from the left edge, y from the channel centre) and measurements
const chkCursors = document.getElementById('chkCursors');
const selCursorCh = document.getElementById('selCursorCh');
const btnCursorReset = document.getElementById('btnCursorReset');
const rngCurX1 = document.getElementById('rngCurX1');
const rngCurX2 = document.getElementById('rngCurX2');
const rngCurY1 = document.getElementById('rngCurY1');
const rngCurY2 = document.getElementById('rngCurY2');
const scopeCursors = { x1: 2, x2: 7, y1: 2, y2: -2 };
const scopeOffsets = { ch1: 0, ch2: -2 };
const scopeGeometry = { divX: 80, divY: 60, centerY: 240, ch1CenterY: 240, ch2CenterY: 360, ch1Visible: true, ch2Visible: true };
let draggedCursor = null;
let draggedChannel = null;

function syncCursorSliders() {
  if (rngCurX1) rngCurX1.value = scopeCursors.x1.toFixed(2);
  if (rngCurX2) rngCurX2.value = scopeCursors.x2.toFixed(2);
  if (rngCurY1) rngCurY1.value = scopeCursors.y1.toFixed(2);
  if (rngCurY2) rngCurY2.value = scopeCursors.y2.toFixed(2);
}

for (const [key, el] of [['x1', rngCurX1], ['x2', rngCurX2], ['y1', rngCurY1], ['y2', rngCurY2]]) {
  if (!el) continue;
  el.addEventListener('input', () => {
    scopeCursors[key] = parseFloat(el.value);
    if (chkCursors && !chkCursors.checked) chkCursors.checked = true;
  });
}

if (btnCursorReset) {
  btnCursorReset.addEventListener('click', () => {
    Object.assign(scopeCursors, { x1: 2, x2: 7, y1: 2, y2: -2 });
    syncCursorSliders();
    if (chkCursors && !chkCursors.checked) chkCursors.checked = true;
  });
}

function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

function scopeMouse(e) {
  const rect = scopeCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (scopeCanvas.width / rect.width),
    y: (e.clientY - rect.top) * (scopeCanvas.height / rect.height)
  };
}

function cursorAt(pos) {
  const { divX, divY, centerY } = scopeGeometry;
  const hits = [
    ['x1', Math.abs(pos.x - scopeCursors.x1 * divX)],
    ['x2', Math.abs(pos.x - scopeCursors.x2 * divX)],
    ['y1', Math.abs(pos.y - (centerY - scopeCursors.y1 * divY))],
    ['y2', Math.abs(pos.y - (centerY - scopeCursors.y2 * divY))]
  ].filter(([, d]) => d <= 16);
  hits.sort((a, b) => a[1] - b[1]);
  return hits.length ? hits[0][0] : null;
}

function channelHandleAt(pos) {
  if (pos.x > 28) return null;
  const hits = [];
  if (scopeGeometry.ch1Visible) hits.push(['ch1', Math.abs(pos.y - scopeGeometry.ch1CenterY)]);
  if (scopeGeometry.ch2Visible) hits.push(['ch2', Math.abs(pos.y - scopeGeometry.ch2CenterY)]);
  const filtered = hits.filter(([, d]) => d <= 14);
  filtered.sort((a, b) => a[1] - b[1]);
  return filtered.length ? filtered[0][0] : null;
}

scopeCanvas.addEventListener('pointerdown', (e) => {
  const pos = scopeMouse(e);
  const chHit = channelHandleAt(pos);
  if (chHit) {
    draggedChannel = chHit;
    scopeCanvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }
  if (!chkCursors.checked) return;
  const hit = cursorAt(pos);
  if (hit) {
    draggedCursor = hit;
    scopeCanvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
});
scopeCanvas.addEventListener('pointermove', (e) => {
  const pos = scopeMouse(e);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  if (draggedChannel) {
    const midY = scopeCanvas.height / 2;
    const divY = scopeGeometry.divY || 60;
    scopeOffsets[draggedChannel] = clamp((midY - pos.y) / divY, -3.8, 3.8);
    return;
  }
  if (draggedCursor && chkCursors.checked) {
    const { divX, divY, centerY } = scopeGeometry;
    if (draggedCursor[0] === 'x') scopeCursors[draggedCursor] = clamp(pos.x / divX, 0, ScopeMath.X_DIVS);
    else scopeCursors[draggedCursor] = clamp((centerY - pos.y) / divY, -ScopeMath.Y_DIVS / 2, ScopeMath.Y_DIVS / 2);
    syncCursorSliders();
    return;
  }
  if (channelHandleAt(pos)) {
    scopeCanvas.style.cursor = 'ns-resize';
  } else if (chkCursors.checked) {
    const hit = cursorAt(pos);
    scopeCanvas.style.cursor = hit ? (hit[0] === 'x' ? 'ew-resize' : 'ns-resize') : '';
  } else {
    scopeCanvas.style.cursor = '';
  }
});
scopeCanvas.addEventListener('dblclick', (e) => {
  const chHit = channelHandleAt(scopeMouse(e));
  if (chHit === 'ch1') scopeOffsets.ch1 = 0;
  else if (chHit === 'ch2') scopeOffsets.ch2 = -2;
});
function releaseCursorDrag(e) {
  if ((draggedCursor || draggedChannel) && scopeCanvas.hasPointerCapture && scopeCanvas.hasPointerCapture(e.pointerId)) {
    scopeCanvas.releasePointerCapture(e.pointerId);
  }
  draggedCursor = null;
  draggedChannel = null;
}
scopeCanvas.addEventListener('pointerup', releaseCursorDrag);
scopeCanvas.addEventListener('pointercancel', releaseCursorDrag);
window.addEventListener('mouseup', () => { draggedCursor = null; draggedChannel = null; });

function drawCursors(centerY, divX, divY, width, height) {
  scopeGeometry.divX = divX;
  scopeGeometry.divY = divY;
  scopeGeometry.centerY = centerY;
  scopeCtx.save();
  scopeCtx.strokeStyle = '#f472b6';
  scopeCtx.fillStyle = '#f472b6';
  scopeCtx.lineWidth = 1.5;
  scopeCtx.setLineDash([6, 4]);
  scopeCtx.font = 'bold 11px Cascadia Code, monospace';
  scopeCtx.beginPath();
  for (const [key] of [['x1'], ['x2']]) {
    const x = scopeCursors[key] * divX;
    scopeCtx.moveTo(x, 0);
    scopeCtx.lineTo(x, height);
  }
  for (const [key] of [['y1'], ['y2']]) {
    const y = centerY - scopeCursors[key] * divY;
    scopeCtx.moveTo(0, y);
    scopeCtx.lineTo(width, y);
  }
  scopeCtx.stroke();
  scopeCtx.setLineDash([]);
  for (const [key, label] of [['x1', 'X1'], ['x2', 'X2']]) {
    const x = Math.min(width - 26, Math.max(2, scopeCursors[key] * divX - 12));
    scopeCtx.fillStyle = 'rgba(244, 114, 182, 0.9)';
    scopeCtx.fillRect(x, 38, 24, 16);
    scopeCtx.fillStyle = '#030610';
    scopeCtx.fillText(label, x + 5, 50);
  }
  for (const [key, label] of [['y1', 'Y1'], ['y2', 'Y2']]) {
    const y = Math.min(height - 18, Math.max(2, centerY - scopeCursors[key] * divY - 8));
    scopeCtx.fillStyle = 'rgba(244, 114, 182, 0.9)';
    scopeCtx.fillRect(width - 28, y, 26, 16);
    scopeCtx.fillStyle = '#030610';
    scopeCtx.fillText(label, width - 22, y + 12);
  }
  scopeCtx.restore();
}

// Capture history: snapshots of the streamed waveforms, shown as a reference overlay or exported to CSV
const captures = ScopeCaptures.createStore(20);
const selCaptures = document.getElementById('selCaptures');
const chkCaptureOverlay = document.getElementById('chkCaptureOverlay');

function selectedCapture() {
  return selCaptures.value ? captures.get(Number(selCaptures.value)) : undefined;
}

function refreshCaptureList(selectId) {
  selCaptures.innerHTML = '';
  for (const c of captures.list()) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = ScopeCaptures.captureLabel(c);
    selCaptures.appendChild(opt);
  }
  const last = captures.list().slice(-1)[0];
  if (selectId !== undefined) selCaptures.value = selectId;
  else if (last) selCaptures.value = last.id;
}

function takeCapture() {
  const snapshot = {
    tb: liveScopeMeta.tb, v1: liveScopeMeta.v1, v2: liveScopeMeta.v2,
    ch1En: liveScopeMeta.ch1En, ch2En: liveScopeMeta.ch2En,
    wave1: liveScopeWave1, wave2: liveScopeWave2, takenAt: new Date()
  };
  if (Date.now() - lastScopeWaveTime >= 2500 || !ScopeCaptures.isCapturable(snapshot)) {
    showToast(t('toast.no_capture'));
    return;
  }
  const c = captures.add(snapshot);
  refreshCaptureList(c.id);
  showToast(t('toast.capture_taken', { id: c.id }));
}

document.getElementById('btnCapture').addEventListener('click', takeCapture);
document.getElementById('btnCaptureDelete').addEventListener('click', () => {
  const c = selectedCapture();
  if (!c) return;
  captures.remove(c.id);
  refreshCaptureList();
});
document.getElementById('btnCaptureCsv').addEventListener('click', async () => {
  const c = selectedCapture();
  if (!c) return;
  const res = await window.api.saveCsv(`Oszilloskop_Aufnahme_${c.id}.csv`, ScopeCaptures.captureToCsv(c));
  if (res && res.success) showToast(t('toast.csv_saved', { path: res.filePath }));
});

// Reference trace of the selected capture, drawn in white over the live traces (scaled to the current V/div)
function drawReference(c, ch1CenterY, ch2CenterY, width, divY) {
  scopeCtx.save();
  scopeCtx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  scopeCtx.lineWidth = 1.5;
  scopeCtx.setLineDash([5, 4]);
  for (const [wave, enabled, capVdiv, curVdiv, centerY] of [
    [c.wave1, c.ch1En, c.v1, liveScopeMeta.v1, ch1CenterY], [c.wave2, c.ch2En, c.v2, liveScopeMeta.v2, ch2CenterY]
  ]) {
    const capMv = ScopeMath.parseVdivMv(capVdiv);
    const curMv = ScopeMath.parseVdivMv(curVdiv) || capMv;
    if (!wave || !enabled || !capMv) continue;
    scopeCtx.beginPath();
    for (let i = 0; i < wave.length; i++) {
      const x = (i / (wave.length - 1)) * width;
      const y = centerY - (ScopeMath.rawToMv(wave[i], capMv) / curMv) * divY;
      if (i === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
    }
    scopeCtx.stroke();
  }
  scopeCtx.setLineDash([]);
  scopeCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  scopeCtx.font = '11px Cascadia Code, monospace';
  scopeCtx.fillText(t('scope.capture_ref', { label: ScopeCaptures.captureLabel(c) }), 14, 14);
  scopeCtx.restore();
}

// Maths trace and XY mode
const chkXY = document.getElementById('chkXY');
const selMath = document.getElementById('selMath');

function drawXY(points, centerX, centerY, divX, divY) {
  scopeCtx.save();
  scopeCtx.strokeStyle = '#4ade80';
  scopeCtx.lineWidth = 2;
  scopeCtx.shadowColor = '#4ade80';
  scopeCtx.shadowBlur = 0;
  scopeCtx.beginPath();
  points.forEach((p, i) => {
    const x = centerX + p.x * divX;
    const y = centerY - p.y * divY;
    if (i === 0) scopeCtx.moveTo(x, y);
    else scopeCtx.lineTo(x, y);
  });
  scopeCtx.stroke();
  scopeCtx.restore();
}

// Sum / difference of both channels, drawn around the screen centre on the CH1 scale
function drawMath(op, centerY, width, divY, height) {
  const vdiv1 = ScopeMath.parseVdivMv(liveScopeMeta.v1);
  const mv = liveScopeMeta.ch1En && liveScopeMeta.ch2En
    ? ScopeMath.mathTrace(op, liveScopeWave1, liveScopeWave2, vdiv1, ScopeMath.parseVdivMv(liveScopeMeta.v2))
    : null;
  if (!mv) return;
  scopeCtx.save();
  scopeCtx.strokeStyle = '#c084fc';
  scopeCtx.lineWidth = 2;
  scopeCtx.beginPath();
  mv.forEach((value, i) => {
    const x = (i / (mv.length - 1)) * width;
    const y = centerY - (value / vdiv1) * divY;
    if (i === 0) scopeCtx.moveTo(x, y);
    else scopeCtx.lineTo(x, y);
  });
  scopeCtx.stroke();
  scopeCtx.fillStyle = '#c084fc';
  scopeCtx.font = '11px Cascadia Code, monospace';
  const opLabel = op === 'add' ? 'CH1+CH2' : op === 'mul' ? 'CH1×CH2' : 'CH1-CH2';
  scopeCtx.fillText(t('scope.math_label', { op: opLabel, vdiv: liveScopeMeta.v1 }), 14, height - 28);
  scopeCtx.restore();
}

chkXY.addEventListener('change', () => {
  if (chkXY.checked && !(liveScopeMeta.ch1En && liveScopeMeta.ch2En)) showToast(t('scope.xy_need_both'));
});

// Bus decoding of the current frame (see bus_decode.js). The last decoded text stays visible for 2 s
// because a 180-sample frame often holds nothing decodable while the bus is idle between frames.
const selBusProto = document.getElementById('selBusProto');
const selBusBaud = document.getElementById('selBusBaud');
const busOutput = document.getElementById('busOutput');
let busLastText = '';
let busLastAt = 0;

function decodeBusFrame(proto) {
  const tbNs = ScopeMath.parseTimebaseNs(liveScopeMeta.tb);
  if (proto === 'uart') {
    if (!liveScopeMeta.ch1En || !tbNs) return { text: '' };
    let baud = selBusBaud.value === 'auto' ? BusDecode.estimateBaud(liveScopeWave1, tbNs) : Number(selBusBaud.value);
    if (!baud) return { note: t('scope.bus_no_baud') };
    const r = BusDecode.decodeUart(liveScopeWave1, { baud, tbNs });
    if (r.error === 'too_fast') return { note: t('scope.bus_too_fast') };
    return { text: BusDecode.formatBytes(r.bytes), prefix: t('scope.bus_baud_found', { baud }) };
  }
  if (!liveScopeMeta.ch1En || !liveScopeMeta.ch2En) return { note: t('scope.bus_need_both') };
  if (proto === 'i2c') return { text: BusDecode.formatI2c(BusDecode.decodeI2c(liveScopeWave1, liveScopeWave2)) };
  return { text: BusDecode.formatBytes(BusDecode.decodeSpi(liveScopeWave1, liveScopeWave2)) };
}

function updateBusDecode(live) {
  const proto = selBusProto.value;
  selBusBaud.disabled = proto !== 'uart';
  if (!proto) { setText(busOutput, ''); busLastText = ''; return; }
  if (!live) { setText(busOutput, t('scope.bus_no_live')); return; }
  const r = decodeBusFrame(proto);
  if (r.note) { setText(busOutput, r.note); return; }
  const now = Date.now();
  if (r.text) {
    busLastText = r.prefix ? `${r.prefix}\n${r.text}` : r.text;
    busLastAt = now;
  } else if (now - busLastAt > 2000) {
    busLastText = '';
  }
  setText(busOutput, busLastText || t('scope.bus_nothing'));
}

function setCells(prefix, values) {
  for (const [key, text] of Object.entries(values)) setText(document.getElementById(prefix + key), text);
}

function updateScopeReadouts(live) {
  const vdiv = { 1: ScopeMath.parseVdivMv(liveScopeMeta.v1), 2: ScopeMath.parseVdivMv(liveScopeMeta.v2) };
  const tbNs = ScopeMath.parseTimebaseNs(liveScopeMeta.tb);
  const none = '--';

  // Cursor table: time from the left edge of the screen, voltage from the zero line of the chosen channel
  const cursorVdiv = (live && vdiv[selCursorCh.value]) ? vdiv[selCursorCh.value] : (selCursorCh.value === '2' ? ch2Scale : ch1Scale) * 1000;
  const cursorTbNs = (live && tbNs) ? tbNs : timebaseVal * 1e6;
  if (chkCursors.checked && cursorVdiv && cursorTbNs) {
    const r = ScopeMath.cursorReadout(scopeCursors, cursorVdiv, cursorTbNs);
    setCells('cur', {
      X1: ScopeMath.formatTime(scopeCursors.x1 * cursorTbNs), X2: ScopeMath.formatTime(scopeCursors.x2 * cursorTbNs),
      Dx: ScopeMath.formatTime(r.dtNs), Y1: ScopeMath.formatVoltage(r.v1Mv), Y2: ScopeMath.formatVoltage(r.v2Mv),
      Dy: ScopeMath.formatVoltage(r.dvMv), Freq: ScopeMath.formatFreq(r.freqHz)
    });
  } else {
    setCells('cur', { X1: none, X2: none, Dx: none, Y1: none, Y2: none, Dy: none, Freq: none });
  }

  // Measurement table, one column per channel
  for (const [n, wave, enabled] of [[1, liveScopeWave1, liveScopeMeta.ch1En], [2, liveScopeWave2, liveScopeMeta.ch2En]]) {
    const m = live && enabled ? ScopeMath.measureWave(wave, vdiv[n], tbNs) : null;
    setCells(`m${n}_`, m ? {
      vpp: ScopeMath.formatVoltage(m.vpp), vmax: ScopeMath.formatVoltage(m.vmax), vmin: ScopeMath.formatVoltage(m.vmin),
      vmean: ScopeMath.formatVoltage(m.vmean), vrms: ScopeMath.formatVoltage(m.vrms), freq: ScopeMath.formatFreq(m.freqHz, freqUnit),
      duty: m.dutyPct === null ? none : `${m.dutyPct.toFixed(0)} %`, rise: m.riseNs === null ? none : ScopeMath.formatTime(m.riseNs)
    } : { vpp: none, vmax: none, vmin: none, vmean: none, vrms: none, freq: none, duty: none, rise: none });
  }
}

function renderScope() {
  const width = scopeCanvas.width;
  const height = scopeCanvas.height;
  const centerY = height / 2;

  const persist = document.getElementById('chkPersist').checked;
  if (persist) {
    scopeCtx.fillStyle = 'rgba(3, 6, 16, 0.22)';
    scopeCtx.fillRect(0, 0, width, height);
  } else {
    scopeCtx.fillStyle = '#030610';
    scopeCtx.fillRect(0, 0, width, height);
  }

  // Draw Grid
  scopeCtx.strokeStyle = 'rgba(0, 242, 254, 0.12)';
  scopeCtx.lineWidth = 1;
  const divX = width / 10;
  const divY = height / 8;

  for (let x = 0; x <= width; x += divX) {
    scopeCtx.beginPath();
    scopeCtx.moveTo(x, 0);
    scopeCtx.lineTo(x, height);
    scopeCtx.stroke();
  }
  for (let y = 0; y <= height; y += divY) {
    scopeCtx.beginPath();
    scopeCtx.moveTo(0, y);
    scopeCtx.lineTo(width, y);
    scopeCtx.stroke();
  }

  // Center axes with tick marks
  scopeCtx.strokeStyle = 'rgba(0, 242, 254, 0.25)';
  scopeCtx.beginPath();
  scopeCtx.moveTo(0, centerY);
  scopeCtx.lineTo(width, centerY);
  scopeCtx.moveTo(width / 2, 0);
  scopeCtx.lineTo(width / 2, height);
  scopeCtx.stroke();

    const hasHardwareWave = (Date.now() - lastScopeWaveTime < 2500) && (liveScopeWave1 || liveScopeWave2);

  // Live status badge on canvas (unten links, damit keine Kollision mit den Messwert-Badges oben entsteht)
  scopeCtx.font = '11px Cascadia Code, monospace';
  if (hasHardwareWave) {
    scopeCtx.fillStyle = '#10b981';
    scopeCtx.fillText(t('scope.live_badge', { tb: liveScopeMeta.tb, v1: liveScopeMeta.v1, v2: liveScopeMeta.v2 }), 14, height - 12);
  } else {
    scopeCtx.fillStyle = '#64748b';
    scopeCtx.fillText(t('scope.sim_badge'), 14, height - 12);
    if (isLiveSerialConnected) {
      scopeCtx.fillText(t('scope.sim_hint'), 14, height - 28);
    }
  }

  const showCh1 = document.getElementById('chkCh1').checked;
  const showCh2 = document.getElementById('chkCh2').checked;
  const showFft = document.getElementById('chkFft').checked;

  const ch1CenterY = centerY - scopeOffsets.ch1 * divY;
  const ch2CenterY = centerY - scopeOffsets.ch2 * divY;
  scopeGeometry.divX = divX;
  scopeGeometry.divY = divY;
  scopeGeometry.ch1CenterY = ch1CenterY;
  scopeGeometry.ch2CenterY = ch2CenterY;
  scopeGeometry.ch1Visible = showCh1;
  scopeGeometry.ch2Visible = showCh2;

  // Draggable Ground Reference Markers (CH1/CH2)
  scopeCtx.save();
  scopeCtx.font = 'bold 10px Cascadia Code, monospace';
  if (showCh1) {
    scopeCtx.fillStyle = '#facc15';
    scopeCtx.beginPath();
    scopeCtx.moveTo(0, ch1CenterY - 8);
    scopeCtx.lineTo(18, ch1CenterY - 8);
    scopeCtx.lineTo(24, ch1CenterY);
    scopeCtx.lineTo(18, ch1CenterY + 8);
    scopeCtx.lineTo(0, ch1CenterY + 8);
    scopeCtx.closePath();
    scopeCtx.fill();
    scopeCtx.fillStyle = '#030610';
    scopeCtx.fillText('1', 5, ch1CenterY + 3.5);
  }
  if (showCh2) {
    scopeCtx.fillStyle = '#00f2fe';
    scopeCtx.beginPath();
    scopeCtx.moveTo(0, ch2CenterY - 8);
    scopeCtx.lineTo(18, ch2CenterY - 8);
    scopeCtx.lineTo(24, ch2CenterY);
    scopeCtx.lineTo(18, ch2CenterY + 8);
    scopeCtx.lineTo(0, ch2CenterY + 8);
    scopeCtx.closePath();
    scopeCtx.fill();
    scopeCtx.fillStyle = '#030610';
    scopeCtx.fillText('2', 5, ch2CenterY + 3.5);
  }
  scopeCtx.restore();

  const xyPoints = chkXY.checked && hasHardwareWave && liveScopeMeta.ch1En && liveScopeMeta.ch2En
    ? ScopeMath.xyPoints(liveScopeWave1, liveScopeWave2, ScopeMath.parseVdivMv(liveScopeMeta.v1), ScopeMath.parseVdivMv(liveScopeMeta.v2))
    : null;

  if (xyPoints) {
    drawXY(xyPoints, width / 2, centerY, divX, divY);
  } else if (hasHardwareWave) {
    // REAL HARDWARE CH1 WAVE (Gelb, Hardware-Kanal 1 oben)
    if (showCh1 && liveScopeWave1 && liveScopeWave1.length > 1) {
      scopeCtx.strokeStyle = '#facc15';
      scopeCtx.lineWidth = 2.5;
      scopeCtx.shadowColor = '#facc15';
      scopeCtx.shadowBlur = 0;
      scopeCtx.beginPath();
      const n = liveScopeWave1.length;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * width;
        const raw = liveScopeWave1[i];
        const delta = raw - 128;
        const y = ch1CenterY - (delta / ScopeMath.COUNTS_PER_DIV) * divY;
        if (i === 0) scopeCtx.moveTo(x, y);
        else scopeCtx.lineTo(x, y);
      }
      scopeCtx.stroke();
      scopeCtx.shadowBlur = 0;
    }

    // REAL HARDWARE CH2 WAVE (Cyan/Blau, Hardware-Kanal 2 unten)
    if (showCh2 && liveScopeWave2 && liveScopeWave2.length > 1) {
      scopeCtx.strokeStyle = '#00f2fe';
      scopeCtx.lineWidth = 2.2;
      scopeCtx.shadowColor = '#00f2fe';
      scopeCtx.shadowBlur = 0;
      scopeCtx.beginPath();
      const n = liveScopeWave2.length;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * width;
        const raw = liveScopeWave2[i];
        const delta = raw - 128;
        const y = ch2CenterY - (delta / ScopeMath.COUNTS_PER_DIV) * divY;
        if (i === 0) scopeCtx.moveTo(x, y);
        else scopeCtx.lineTo(x, y);
      }
      scopeCtx.stroke();
      scopeCtx.shadowBlur = 0;
    }
  } else {
    if (scopeRunning) {
      scopePhase += 0.05 * (genFreq / 1000) * timebaseVal;
    }

    // CH1 Wave (Gelb, oben)
    if (showCh1) {
      scopeCtx.strokeStyle = '#facc15';
      scopeCtx.lineWidth = 2.5;
      scopeCtx.shadowColor = '#facc15';
      scopeCtx.shadowBlur = 0;
      scopeCtx.beginPath();

      for (let x = 0; x < width; x++) {
        const t = (x / width) * Math.PI * 4 * timebaseVal + scopePhase;
        let val = Math.sin(t);
        if (genWave === 'square') val = Math.sin(t) >= 0 ? 1 : -1;
        else if (genWave === 'tri') val = (2 / Math.PI) * Math.asin(Math.sin(t));
        else if (genWave === 'ecg') {
          const mod = (t % (Math.PI * 2));
          val = mod > 1.0 && mod < 1.4 ? Math.sin((mod - 1.0) * Math.PI * 5) * 1.8 : Math.sin(t * 0.5) * 0.2;
        }

        const y = ch1CenterY - (val * divY * 1.5) / ch1Scale;
        if (x === 0) scopeCtx.moveTo(x, y);
        else scopeCtx.lineTo(x, y);
      }
      scopeCtx.stroke();
      scopeCtx.shadowBlur = 0;
    }

    // CH2 Wave (Cyan/Blau, unten)
    if (showCh2) {
      scopeCtx.strokeStyle = '#00f2fe';
      scopeCtx.lineWidth = 2.2;
      scopeCtx.shadowColor = '#00f2fe';
      scopeCtx.shadowBlur = 0;
      scopeCtx.beginPath();

      for (let x = 0; x < width; x++) {
        const t = (x / width) * Math.PI * 6 * timebaseVal + (scopePhase * 1.3);
        const val = Math.cos(t);
        const y = ch2CenterY - (val * divY * 1.2) / ch2Scale;
        if (x === 0) scopeCtx.moveTo(x, y);
        else scopeCtx.lineTo(x, y);
      }
      scopeCtx.stroke();
      scopeCtx.shadowBlur = 0;
    }

    // Update Simulated Stats
    const vpp1 = (3.3 * (1 / ch1Scale)).toFixed(2);
    const vrms1 = (vpp1 * 0.35355).toFixed(2);
    document.getElementById('statCh1Vpp').innerText = `${vpp1} Vpp`;
    document.getElementById('statCh1Vrms').innerText = `${vrms1} Vrms`;
    document.getElementById('statCh1Freq').innerText = `${genFreq} Hz`;
  }

  if (!xyPoints && hasHardwareWave && selMath.value) drawMath(selMath.value, centerY, width, divY, height);
  const refCapture = chkCaptureOverlay.checked ? selectedCapture() : undefined;
  if (refCapture) drawReference(refCapture, ch1CenterY, ch2CenterY, width, divY);
  if (chkCursors.checked) {
    drawCursors(selCursorCh.value === '2' ? ch2CenterY : ch1CenterY, divX, divY, width, height);
  }
  updateScopeReadouts(hasHardwareWave);
  updateBusDecode(hasHardwareWave);
  renderMiniScopePreview();

  requestAnimationFrame(renderScope);
}
requestAnimationFrame(renderScope);

// ==========================================
// 2. SCREENSHOT-GALERIE
// ==========================================
async function loadScreenshots() {
  const galleryList = document.getElementById('galleryList');
  const emptyState = document.getElementById('galleryEmpty');
  const badge = document.getElementById('badgeGalleryCount');

  try {
    const list = await window.api.getScreenshots();
    badge.innerText = list.length;

    if (list.length === 0) {
      galleryList.innerHTML = '';
      galleryList.appendChild(emptyState);
      return;
    }

    galleryList.innerHTML = '';
    list.forEach(item => {
      const card = document.createElement('div');
      card.className = 'gallery-card';
      const dateStr = new Date(item.mtime).toLocaleString(DATE_LOCALES[translator.lang]);
      card.innerHTML = `
        <img class="gallery-thumb" src="${item.previewBase64}" alt="${item.filename}">
        <div class="gallery-card-meta">
          <span class="filename">${item.filename}</span>
          <span class="date">${dateStr}</span>
        </div>
      `;
      card.addEventListener('click', () => {
        document.querySelectorAll('.gallery-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        showScreenshotPreview(item);
      });
      galleryList.appendChild(card);
    });

    if (list.length > 0) {
      showScreenshotPreview(list[0]);
    }
  } catch (e) {
    console.error('Error loading screenshots:', e);
  }
}

function previewImageToPngBlob(imgEl) {
  return new Promise((resolve, reject) => {
    if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) {
      reject(new Error('Image not loaded'));
      return;
    }
    const cvs = document.createElement('canvas');
    cvs.width = imgEl.naturalWidth;
    cvs.height = imgEl.naturalHeight;
    const ctx = cvs.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas unavailable'));
      return;
    }
    ctx.drawImage(imgEl, 0, 0);
    cvs.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('PNG conversion failed'));
    }, 'image/png');
  });
}

function showScreenshotPreview(item) {
  const pane = document.getElementById('galleryPreviewPane');
  pane.style.display = 'flex';
  document.getElementById('previewTitle').innerText = item.filename;
  const imgEl = document.getElementById('previewImage');
  imgEl.src = item.previewBase64;

  const btnSavePng = document.getElementById('btnSaveScreenshotAs');
  if (btnSavePng) {
    btnSavePng.onclick = async () => {
      try {
        const blob = await previewImageToPngBlob(imgEl);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = String(item.filename || 'screenshot').replace(/\.bmp$/i, '') + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(t('toast.png_saved'));
      } catch (e) {
        console.error('PNG save error:', e);
      }
    };
  }

  const btnCopy = document.getElementById('btnCopyScreenshot');
  if (btnCopy) {
    btnCopy.onclick = async () => {
      try {
        const blob = await previewImageToPngBlob(imgEl);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(t('toast.png_copied'));
      } catch (e) {
        console.error('PNG copy error:', e);
      }
    };
  }

  const btnPrintShot = document.getElementById('btnPrintScreenshot');
  if (btnPrintShot) {
    btnPrintShot.onclick = () => {
      if (typeof openPrinterModal === 'function') {
        openPrinterModal('gallery');
      }
    };
  }

  document.getElementById('btnOpenInApp').onclick = () => {
    window.api.openFile(item.fullPath);
  };
}

document.getElementById('btnSyncScreenshots').addEventListener('click', () => {
  loadScreenshots();
  showToast(t('toast.synced'));
});

document.getElementById('btnOpenScreenshotFolder').addEventListener('click', () => {
  if (currentDeviceStatus && currentDeviceStatus.driveLetter) {
    window.api.openInExplorer(currentDeviceStatus.driveLetter);
  }
});

// ==========================================
// 3. ARBITRARY WAVEFORM STUDIO
// ==========================================
const desCanvas = document.getElementById('designerCanvas');
const desCtx = desCanvas.getContext('2d');

function initWavePreset(preset) {
  activeWavePreset = preset;
  customPoints = [];
  const n = wavePoints;

  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    let y = 0.5;

    if (preset === 'sine') {
      y = 0.5 - Math.sin(t) * 0.45;
    } else if (preset === 'halfsine') {
      y = 0.9 - Math.abs(Math.sin(t)) * 0.8;
    } else if (preset === 'square') {
      y = i < n / 2 ? 0.1 : 0.9;
    } else if (preset === 'sawtooth') {
      y = 0.9 - (i / n) * 0.8;
    } else if (preset === 'triangle') {
      y = i < n / 2 ? 0.9 - (i / (n / 2)) * 0.8 : 0.1 + ((i - n / 2) / (n / 2)) * 0.8;
    } else if (preset === 'ecg') {
      const ph = i / n;
      if (ph > 0.4 && ph < 0.45) y = 0.6;
      else if (ph >= 0.45 && ph < 0.52) y = 0.05;
      else if (ph >= 0.52 && ph < 0.58) y = 0.95;
      else if (ph >= 0.65 && ph < 0.8) y = 0.35;
      else y = 0.5;
    } else if (preset === 'exp') {
      y = 0.9 - Math.exp((i / n) * 3) / Math.exp(3) * 0.8;
    } else if (preset === 'noise') {
      y = 0.2 + Math.random() * 0.6;
    }
    customPoints.push(Math.round((1.0 - y) * maxMv));
  }
  drawDesigner();
}

function drawDesigner() {
  const w = desCanvas.width;
  const h = desCanvas.height;
  desCtx.fillStyle = '#060a16';
  desCtx.fillRect(0, 0, w, h);

  // Grid
  desCtx.strokeStyle = 'rgba(0, 242, 254, 0.1)';
  for (let x = 0; x < w; x += w / 8) {
    desCtx.beginPath();
    desCtx.moveTo(x, 0);
    desCtx.lineTo(x, h);
    desCtx.stroke();
  }
  for (let y = 0; y < h; y += h / 6) {
    desCtx.beginPath();
    desCtx.moveTo(0, y);
    desCtx.lineTo(w, y);
    desCtx.stroke();
  }

  // Draw Wave
  if (customPoints.length > 0) {
    desCtx.strokeStyle = '#00f2fe';
    desCtx.lineWidth = 3;
    desCtx.shadowColor = '#00f2fe';
    desCtx.shadowBlur = 10;
    desCtx.beginPath();

    const stepX = w / (customPoints.length - 1);
    for (let i = 0; i < customPoints.length; i++) {
      const valNorm = customPoints[i] / maxMv;
      const x = i * stepX;
      const y = h - (valNorm * (h - 40) + 20);

      if (i === 0) desCtx.moveTo(x, y);
      else desCtx.lineTo(x, y);
    }
    desCtx.stroke();
    desCtx.shadowBlur = 0;

    // Draw dots
    desCtx.fillStyle = '#38bdf8';
    for (let i = 0; i < customPoints.length; i++) {
      const valNorm = customPoints[i] / maxMv;
      const x = i * stepX;
      const y = h - (valNorm * (h - 40) + 20);
      desCtx.beginPath();
      desCtx.arc(x, y, 3, 0, Math.PI * 2);
      desCtx.fill();
    }
  }
}

// Map Arbitrary Designer presets to native OpenScope DDS waveforms (GEN:WAVE:<id>)
const PRESET_TO_DDS_WAVE = {
  sine: 0,      // SIGGEN_WAVE_SINE
  square: 1,    // SIGGEN_WAVE_SQUARE
  sawtooth: 2,  // SIGGEN_WAVE_SAW
  halfsine: 3,  // SIGGEN_WAVE_HALF
  exp: 7,       // SIGGEN_WAVE_EXP_RISE
  triangle: 13, // SIGGEN_WAVE_TRIANGLE
  noise: 14     // SIGGEN_WAVE_NOISE
};
const DDS_WAVE_TO_PRESET = Object.fromEntries(
  Object.entries(PRESET_TO_DDS_WAVE).map(([preset, id]) => [id, preset])
);

// Preset clicks
document.querySelectorAll('.btn-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = btn.dataset.preset;
    initWavePreset(preset);
    if (Object.prototype.hasOwnProperty.call(PRESET_TO_DDS_WAVE, preset)) {
      const waveId = PRESET_TO_DDS_WAVE[preset];
      liveGenWave = waveId;
      drawDdsPreview(waveId, liveGenDuty);
      const selWave = document.getElementById('selLiveGenWave');
      if (selWave) selWave.value = String(waveId);
      if (window.api && window.api.sendDmmCommand) {
        window.api.sendDmmCommand(`GEN:WAVE:${waveId}\n`);
      }
    }
  });
});

function renderWavePointsLabels() {
  document.getElementById('lblWavePoints').innerText = t('gen.points', { n: wavePoints });
  document.getElementById('lblPointsCount').innerText = t('gen.points', { n: wavePoints });
}

document.getElementById('rngWavePoints').addEventListener('input', (e) => {
  wavePoints = parseInt(e.target.value);
  renderWavePointsLabels();
  initWavePreset(activeWavePreset);
});

document.getElementById('rngWaveMv').addEventListener('input', (e) => {
  maxMv = parseInt(e.target.value);
  document.getElementById('lblWaveMv').innerText = `${maxMv} mV`;
  document.getElementById('lblMaxAmplitude').innerText = `${maxMv} mV`;
  initWavePreset(activeWavePreset);
});

// Interactive drawing
desCanvas.addEventListener('mousedown', (e) => {
  isDrawingWave = true;
  handleCanvasDraw(e);
});
window.addEventListener('mouseup', () => isDrawingWave = false);
desCanvas.addEventListener('mousemove', (e) => {
  if (isDrawingWave) handleCanvasDraw(e);
});

function handleCanvasDraw(e) {
  const rect = desCanvas.getBoundingClientRect();
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;

  const idx = Math.min(customPoints.length - 1, Math.max(0, Math.round((mouseX / rect.width) * (customPoints.length - 1))));
  const normY = 1.0 - Math.min(1.0, Math.max(0, mouseY / rect.height));
  customPoints[idx] = Math.round(normY * maxMv);
  drawDesigner();
}

initWavePreset('sine');

// Export CSV Waveform to 2C23T
document.getElementById('btnExportWaveform').addEventListener('click', async () => {
  const name = document.getElementById('txtWaveName').value.trim() || 'WAVE1';
  try {
    const res = await window.api.saveWaveformCsv(name, customPoints);
    showToast(t('toast.wave_saved', { name: res.name }));
  } catch (err) {
    alert(err.message || t('error.save'));
  }
});

// ==========================================
// 2C23T FIRMWARE FLASHER MODAL
// ==========================================
const fwModalOverlay = document.getElementById('fwModalOverlay');
const btnOpenFwModal = document.getElementById('btnOpenFwModal');
const btnCloseFwModal = document.getElementById('btnCloseFwModal');
const btnFwCancel = document.getElementById('btnFwCancel');
const btnSelectFwFile = document.getElementById('btnSelectFwFile');
const btnFetchLatestOpenScope = document.getElementById('btnFetchLatestOpenScope');
const fwChannelSelect = document.getElementById('fwChannelSelect');
const btnStartFwFlash = document.getElementById('btnStartFwFlash');
const fwCurrentVer = document.getElementById('fwCurrentVer');
const fwCurrentHw = document.getElementById('fwCurrentHw');
const fwCurrentDrive = document.getElementById('fwCurrentDrive');
const fwSelectedFile = document.getElementById('fwSelectedFile');
const fwValidationBox = document.getElementById('fwValidationBox');
const fwProgressSection = document.getElementById('fwProgressSection');
const fwProgressFill = document.getElementById('fwProgressFill');
const fwProgressLabel = document.getElementById('fwProgressLabel');
const fwProgressPct = document.getElementById('fwProgressPct');

function getDetectedDeviceHw() {
  if (liveHardwareRev) return liveHardwareRev;
  if (currentDeviceStatus && currentDeviceStatus.connected && currentDeviceStatus.hwVersion) {
    return currentDeviceStatus.hwVersion;
  }
  return null;
}

function hasFwDriveReady() {
  return !!(currentDeviceStatus && currentDeviceStatus.connected && currentDeviceStatus.driveLetter);
}

function isFwBusy() {
  return ['writing', 'waiting', 'staging', 'ready', 'applying', 'rebooting', 'bootloader_copied'].includes(fwPhase);
}

function stopFwTimers() {
  if (fwPollTimer) {
    clearInterval(fwPollTimer);
    fwPollTimer = null;
  }
  if (fwTimeoutTimer) {
    clearTimeout(fwTimeoutTimer);
    fwTimeoutTimer = null;
  }
  if (fwBootloaderGraceTimer) {
    clearTimeout(fwBootloaderGraceTimer);
    fwBootloaderGraceTimer = null;
  }
}

function setFwProgress(pct, text) {
  if (!fwProgressSection) return;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  fwProgressSection.hidden = false;
  if (fwProgressFill) fwProgressFill.style.width = `${clamped}%`;
  if (fwProgressPct) fwProgressPct.innerText = `${clamped}%`;
  if (fwProgressLabel) fwProgressLabel.innerText = text || '';
}

function normalizeFwVersionToken(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^(?:openscope|open2c23t)\s*/i, '');
  const match = cleaned.match(/v?(\d+(?:\.\d+)+)/i);
  return match ? match[1] : null;
}

function isSameFwVersion(installedVersion, targetTagOrFilename) {
  const a = normalizeFwVersionToken(installedVersion);
  const b = normalizeFwVersionToken(targetTagOrFilename);
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

function formatFwValidation(val) {
  if (!val) return null;
  const sizeKb = val.size ? (val.size / 1024).toFixed(1) : '0.0';
  const maxKb = val.maxSize ? Math.round(val.maxSize / 1024) : 0;
  if (val.ok) {
    if (liveFirmwareVersion && isSameFwVersion(liveFirmwareVersion, val.filename)) {
      return {
        cls: 'warn',
        text: t('fw.val_warn_same_version', {
          version: liveFirmwareVersion,
          hw: val.deviceHw || val.binaryHw || '2C23T',
          sizeKb,
          maxKb
        })
      };
    }
    if (val.warning === 'hw_unverified') {
      return { cls: 'warn', text: t('fw.val_warn_hw_unverified', { hw: val.binaryHw || '?', sizeKb, maxKb }) };
    }
    if (val.warning === 'binary_hw_unknown') {
      return { cls: 'warn', text: t('fw.val_warn_binary_unknown', { sizeKb, maxKb }) };
    }
    return { cls: 'ok', text: t('fw.val_ok', { hw: val.deviceHw || val.binaryHw || '2C23T', sizeKb, maxKb }) };
  }
  switch (val.reason) {
    case 'bad_filename':
      return { cls: 'err', text: t('fw.err_bad_filename') };
    case 'too_small':
      return { cls: 'err', text: t('fw.err_too_small', { size: val.size || 0 }) };
    case 'too_large':
      return { cls: 'err', text: t('fw.err_too_large', { sizeKb, maxKb }) };
    case 'bad_vector':
      return { cls: 'err', text: t('fw.err_bad_vector') };
    case 'file_hw_conflict':
      return { cls: 'err', text: t('fw.err_file_hw_conflict', { binaryHw: val.binaryHw || '?', filenameHw: val.filenameHw || '?' }) };
    case 'hw_mismatch':
      return { cls: 'err', text: t('fw.err_hw_mismatch', { binaryHw: val.binaryHw || '?', deviceHw: val.deviceHw || '?' }) };
    case 'no_space':
      return { cls: 'err', text: t('fw.err_no_space') };
    default:
      return { cls: 'err', text: t('fw.err_file_missing') };
  }
}

function formatUpdError(code) {
  switch (Number(code)) {
    case 1: return t('fw.upd_err_1');
    case 2: return t('fw.upd_err_2');
    case 3: return t('fw.upd_err_3');
    case 4: return t('fw.upd_err_4');
    case 5: return t('fw.upd_err_5');
    default: return t('fw.upd_err_unknown', { code });
  }
}

function updateFwControls() {
  const busy = isFwBusy();
  if (btnSelectFwFile) btnSelectFwFile.disabled = busy;
  if (btnFetchLatestOpenScope) btnFetchLatestOpenScope.disabled = busy;
  if (fwChannelSelect) fwChannelSelect.disabled = busy;
  if (btnCloseFwModal) btnCloseFwModal.disabled = fwPhase === 'writing';
  if (btnFwCancel) btnFwCancel.disabled = fwPhase === 'writing';
  if (btnStartFwFlash) {
    btnStartFwFlash.disabled = busy || !fwSelectedPath || !fwValidation || !fwValidation.ok || !hasFwDriveReady();
  }
}

function renderFwValidation() {
  if (!fwValidationBox) return;
  const formatted = formatFwValidation(fwValidation);
  if (!formatted) {
    fwValidationBox.hidden = true;
    fwValidationBox.innerText = '';
    fwValidationBox.className = 'fw-validation-box';
  } else {
    fwValidationBox.hidden = false;
    fwValidationBox.innerText = formatted.text;
    fwValidationBox.className = `fw-validation-box ${formatted.cls}`;
  }
  updateFwControls();
}

function refreshFwModalDeviceInfo() {
  if (!fwCurrentVer || !fwCurrentHw || !fwCurrentDrive) return;
  const verText = liveFirmwareVersion
    ? `OpenScope ${liveFirmwareVersion}`
    : (currentDeviceStatus && currentDeviceStatus.connected && currentDeviceStatus.firmwareVersion)
      ? currentDeviceStatus.firmwareVersion
      : (isLiveSerialConnected ? (liveSerialPort || 'USB-CDC') : t('fw.not_connected'));
  const hwText = liveHardwareRev
    || (currentDeviceStatus && currentDeviceStatus.connected && currentDeviceStatus.hwVersion)
    || t('fw.hw_unknown');
  const driveText = (currentDeviceStatus && currentDeviceStatus.connected && currentDeviceStatus.driveLetter)
    ? currentDeviceStatus.driveLetter
    : t('fw.not_connected');

  fwCurrentVer.innerText = verText;
  fwCurrentHw.innerText = hwText;
  fwCurrentDrive.innerText = driveText;

  if (fwModalOverlay && !fwModalOverlay.hidden && fwPhase === 'idle' && fwSelectedPath && window.api && window.api.validateFirmwareFile) {
    const pathSnapshot = fwSelectedPath;
    window.api.validateFirmwareFile(pathSnapshot, getDetectedDeviceHw()).then((val) => {
      if (fwPhase === 'idle' && fwSelectedPath === pathSnapshot && fwModalOverlay && !fwModalOverlay.hidden) {
        fwValidation = val;
        renderFwValidation();
      }
    }).catch(() => {});
  }

  if (fwPhase === 'bootloader_copied' && currentDeviceStatus && currentDeviceStatus.mode === 'OPENSCOPE' && !fwBootloaderGraceTimer) {
    fwBootloaderGraceTimer = setTimeout(() => {
      fwBootloaderGraceTimer = null;
      if (fwPhase === 'bootloader_copied') {
        completeFwSuccess(null);
      }
    }, 2500);
  }

  updateFwControls();
}

function refreshFwModalTexts() {
  if (fwSelectedFile && !fwSelectedPath) {
    fwSelectedFile.innerText = t('fw.no_file');
  }
  refreshFwModalDeviceInfo();
  renderFwValidation();
  if (fwPhase === 'writing') setFwProgress(10, t('fw.phase_writing'));
  else if (fwPhase === 'waiting') setFwProgress(15, t('fw.phase_waiting'));
  else if (fwPhase === 'ready') setFwProgress(85, t('fw.phase_ready'));
  else if (fwPhase === 'applying') setFwProgress(92, t('fw.phase_applying'));
  else if (fwPhase === 'rebooting') setFwProgress(95, t('fw.phase_rebooting'));
  else if (fwPhase === 'bootloader_copied') setFwProgress(65, t('fw.phase_bootloader_copied'));
  else if (fwPhase === 'done') {
    setFwProgress(100, fwDoneVer ? t('fw.phase_done', { version: fwDoneVer.version, hw: fwDoneVer.hw }) : t('fw.phase_done_generic'));
  } else if (fwPhase === 'error' && fwLastErrorText && fwProgressLabel) {
    fwProgressLabel.innerText = fwLastErrorText;
  }
}

function completeFwSuccess(ver) {
  stopFwTimers();
  fwPhase = 'done';
  fwDoneVer = ver || null;
  const msg = ver ? t('fw.phase_done', { version: ver.version, hw: ver.hw }) : t('fw.phase_done_generic');
  setFwProgress(100, msg);
  showToast(msg, 5000);
  updateFwControls();
}

function failFwUpdate(msg) {
  stopFwTimers();
  fwPhase = 'error';
  fwLastErrorText = msg;
  setFwProgress(0, msg);
  showToast(msg, 5000);
  updateFwControls();
}

function onFwUpdReceived(upd) {
  fwUpdInFlight = false;
  if (!isFwBusy()) return;
  if (upd.state === 1) {
    fwSawActiveUpdate = true;
    fwPhase = 'staging';
    const pct = upd.expected > 0 ? 20 + Math.round((upd.bytes / upd.expected) * 60) : 25;
    const kb = Math.round(upd.bytes / 1024);
    const totalKb = Math.round((upd.expected || upd.bytes) / 1024);
    setFwProgress(Math.min(80, pct), t('fw.phase_staging', { kb, totalKb }));
    updateFwControls();
  } else if (upd.state === 2) {
    fwSawActiveUpdate = true;
    fwPhase = 'ready';
    setFwProgress(85, t('fw.phase_ready'));
    updateFwControls();
  } else if (upd.state === 4) {
    fwSawActiveUpdate = true;
    if (fwPollTimer) {
      clearInterval(fwPollTimer);
      fwPollTimer = null;
    }
    fwPhase = 'applying';
    setFwProgress(92, t('fw.phase_applying'));
    updateFwControls();
  } else if (upd.state === 3) {
    failFwUpdate(formatUpdError(upd.error));
  }
}

function onFwSerialStatusChange(connected) {
  if (!connected && ['waiting', 'staging', 'ready', 'applying', 'bootloader_copied'].includes(fwPhase)) {
    fwSawDisconnect = true;
    if (fwPhase !== 'bootloader_copied') {
      fwPhase = 'rebooting';
      setFwProgress(95, t('fw.phase_rebooting'));
    }
    updateFwControls();
  }
}

function onFwVerReceived(ver) {
  if (['rebooting', 'applying', 'ready', 'staging', 'bootloader_copied'].includes(fwPhase) || (fwPhase === 'waiting' && (fwSawDisconnect || fwSawActiveUpdate))) {
    completeFwSuccess(ver);
  }
}

function openFwModal() {
  if (!fwModalOverlay) return;
  if (!isFwBusy() && fwPhase !== 'idle') {
    fwPhase = 'idle';
    fwSawActiveUpdate = false;
    fwSawDisconnect = false;
    fwLastErrorText = '';
    fwDoneVer = null;
    if (fwProgressSection) fwProgressSection.hidden = true;
  }
  fwModalOverlay.hidden = false;
  refreshFwModalDeviceInfo();
  renderFwValidation();
  if (window.api && window.api.getStatus) {
    window.api.getStatus().then(updateDeviceUI).catch(() => {});
  }
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand('VER?\n');
  }
}

function closeFwModal() {
  if (!fwModalOverlay || fwPhase === 'writing') return;
  fwModalOverlay.hidden = true;
}

if (btnOpenFwModal) btnOpenFwModal.addEventListener('click', openFwModal);
if (btnCloseFwModal) btnCloseFwModal.addEventListener('click', closeFwModal);
if (btnFwCancel) btnFwCancel.addEventListener('click', closeFwModal);
if (fwModalOverlay) {
  fwModalOverlay.addEventListener('click', (e) => {
    if (e.target === fwModalOverlay) closeFwModal();
  });
}

if (btnSelectFwFile) {
  btnSelectFwFile.addEventListener('click', async () => {
    if (isFwBusy() || !window.api || !window.api.selectFirmwareFile) return;
    const picked = await window.api.selectFirmwareFile(getDetectedDeviceHw());
    if (!picked) return;
    fwSelectedPath = picked.filePath;
    fwValidation = picked.validation;
    if (fwSelectedFile) {
      fwSelectedFile.innerText = picked.validation?.filename || picked.filePath;
      fwSelectedFile.title = picked.filePath;
    }
    if (!isFwBusy()) {
      fwPhase = 'idle';
      if (fwProgressSection) fwProgressSection.hidden = true;
    }
    renderFwValidation();
  });
}

if (btnFetchLatestOpenScope) {
  btnFetchLatestOpenScope.addEventListener('click', async () => {
    if (isFwBusy() || !window.api || !window.api.fetchLatestOpenScope) return;
    btnFetchLatestOpenScope.disabled = true;
    showToast(t('fw.fetching_latest'));
    try {
      const channel = fwChannelSelect ? fwChannelSelect.value : 'neoscope';
      const res = await window.api.fetchLatestOpenScope(getDetectedDeviceHw(), channel, liveFirmwareVersion);
      if (!res || !res.ok) {
        if (res && res.reason === 'already_up_to_date') {
          const verLabel = res.tag || liveFirmwareVersion || '';
          fwSelectedPath = null;
          fwValidation = null;
          if (fwSelectedFile) {
            fwSelectedFile.innerText = t('fw.no_file');
            fwSelectedFile.title = '';
          }
          if (fwValidationBox) {
            fwValidationBox.hidden = false;
            fwValidationBox.className = 'fw-validation-box ok';
            fwValidationBox.innerText = t('fw.already_up_to_date', { version: verLabel });
          }
          showToast(t('fw.already_up_to_date', { version: verLabel }), 5000);
        } else if (res && res.reason === 'hw_unknown') {
          showToast(t('fw.fetch_hw_unknown'), 5000);
        } else {
          showToast(t('fw.fetch_error', { message: (res && (res.message || res.reason)) || 'Error' }), 5000);
        }
        return;
      }
      fwSelectedPath = res.filePath;
      fwValidation = res.validation;
      if (fwSelectedFile) {
        fwSelectedFile.innerText = res.validation?.filename || res.filePath;
        fwSelectedFile.title = res.filePath;
      }
      if (!isFwBusy()) {
        fwPhase = 'idle';
        if (fwProgressSection) fwProgressSection.hidden = true;
      }
      renderFwValidation();
      showToast(t('fw.fetch_loaded', { tag: res.tag || '' }), 4500);
    } catch (err) {
      showToast(t('fw.fetch_error', { message: err && err.message ? err.message : 'Error' }), 5000);
    } finally {
      updateFwControls();
    }
  });
}

if (btnStartFwFlash) {
  btnStartFwFlash.addEventListener('click', async () => {
    if (isFwBusy() || !fwSelectedPath || !window.api || !window.api.flashFirmware) return;
    stopFwTimers();
    fwSawActiveUpdate = false;
    fwSawDisconnect = false;
    fwUpdInFlight = false;
    fwUpdSentAt = 0;
    fwLastErrorText = '';
    fwDoneVer = null;
    fwPhase = 'writing';
    setFwProgress(10, t('fw.phase_writing'));
    updateFwControls();

    try {
      const targetHw = getDetectedDeviceHw();
      const res = await window.api.flashFirmware(fwSelectedPath, targetHw);
      if (!res || !res.success) {
        if (res && res.validation) {
          fwValidation = res.validation;
          fwPhase = 'idle';
          if (fwProgressSection) fwProgressSection.hidden = true;
          renderFwValidation();
          return;
        }
        failFwUpdate(t('fw.phase_write_error', { message: 'Unknown' }));
        return;
      }

      if ((currentDeviceStatus && currentDeviceStatus.mode === 'BOOTLOADER') || !isLiveSerialConnected) {
        fwPhase = 'bootloader_copied';
        setFwProgress(65, t('fw.phase_bootloader_copied'));
      } else {
        fwPhase = 'waiting';
        setFwProgress(15, t('fw.phase_waiting'));
        fwPollTimer = setInterval(() => {
          if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
            if (!fwUpdInFlight || Date.now() - fwUpdSentAt > 2500) {
              fwUpdInFlight = true;
              fwUpdSentAt = Date.now();
              window.api.sendDmmCommand('UPD?\n');
            }
          }
        }, 800);
        fwUpdInFlight = true;
        fwUpdSentAt = Date.now();
        window.api.sendDmmCommand('UPD?\n');
      }

      fwTimeoutTimer = setTimeout(() => {
        if (isFwBusy()) {
          failFwUpdate(t('fw.phase_timeout'));
        }
      }, 90000);
      updateFwControls();
    } catch (err) {
      failFwUpdate(t('fw.phase_write_error', { message: err && err.message ? err.message : String(err) }));
    }
  });
}

// ==========================================
// COLLAPSIBLE SIDEBAR NAVIGATION
// ==========================================
const appSidebar = document.getElementById('appSidebar');
const btnToggleSidebar = document.getElementById('btnToggleSidebar');
let sidebarCollapsed = localStorage.getItem('sidebarCollapsed') !== 'false';

function applySidebarState(collapsed) {
  sidebarCollapsed = !!collapsed;
  if (appSidebar) appSidebar.classList.toggle('collapsed', sidebarCollapsed);
  localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed));
  if (btnToggleSidebar) {
    btnToggleSidebar.title = t(sidebarCollapsed ? 'sidebar.expand' : 'sidebar.collapse');
    btnToggleSidebar.setAttribute('aria-expanded', String(!sidebarCollapsed));
  }
}

if (btnToggleSidebar) {
  btnToggleSidebar.addEventListener('click', (e) => {
    e.stopPropagation();
    applySidebarState(!sidebarCollapsed);
  });
}

if (appSidebar) {
  appSidebar.addEventListener('click', (e) => {
    if (sidebarCollapsed && !e.target.closest('button')) {
      applySidebarState(false);
    }
  });
}

applySidebarState(sidebarCollapsed);

const selSerialPort = document.getElementById('selSerialPort');
let preferredComPort = localStorage.getItem('preferredComPort') || 'AUTO';
let isRefreshingPorts = false;

async function refreshSerialPortList() {
  if (!selSerialPort || !window.api || !window.api.listSerialPorts || isRefreshingPorts) return;
  isRefreshingPorts = true;
  try {
    const info = await window.api.listSerialPorts();
    const ports = (info && Array.isArray(info.ports)) ? info.ports : [];
    const currentVal = preferredComPort || 'AUTO';

    selSerialPort.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'AUTO';
    autoOpt.textContent = t('header.com_auto');
    selSerialPort.appendChild(autoOpt);

    const seen = new Set(['AUTO']);
    for (const entry of ports) {
      if (!entry || !entry.port || seen.has(entry.port)) continue;
      seen.add(entry.port);
      const opt = document.createElement('option');
      opt.value = entry.port;
      opt.textContent = entry.is2c23t ? `${entry.port} (2C23T)` : entry.port;
      selSerialPort.appendChild(opt);
    }

    if (currentVal !== 'AUTO' && !seen.has(currentVal)) {
      const savedOpt = document.createElement('option');
      savedOpt.value = currentVal;
      savedOpt.textContent = currentVal;
      selSerialPort.appendChild(savedOpt);
    }
    selSerialPort.value = currentVal;
  } catch (e) {} finally {
    isRefreshingPorts = false;
  }
}

if (selSerialPort) {
  if (preferredComPort !== 'AUTO' && window.api && window.api.setSerialPort) {
    window.api.setSerialPort(preferredComPort);
  }
  refreshSerialPortList();
  selSerialPort.addEventListener('focus', () => refreshSerialPortList());
  selSerialPort.addEventListener('mousedown', () => refreshSerialPortList());
  selSerialPort.addEventListener('change', async () => {
    const val = selSerialPort.value || 'AUTO';
    preferredComPort = val;
    localStorage.setItem('preferredComPort', val);
    if (window.api && window.api.setSerialPort) {
      await window.api.setSerialPort(val);
    }
    showToast(t('toast.com_port_set', { port: val === 'AUTO' ? t('header.com_auto') : val }));
  });
}

// ==========================================
// LANGUAGE SELECTOR
// ==========================================
const selLanguage = document.getElementById('selLanguage');

// Re-renders every text that JS wrote itself (state-dependent), after the static data-i18n texts.
function refreshDynamicTexts() {
  if (currentDeviceStatus) updateDeviceUI(currentDeviceStatus);
  if (serialUiShown) updateSerialConnectionUI(isLiveSerialConnected, liveSerialPort);
  if (typeof refreshFwModalTexts === 'function') refreshFwModalTexts();
  if (typeof refreshSerialPortList === 'function') refreshSerialPortList();
  applySidebarState(sidebarCollapsed);
  renderDmmRange();
  renderWavePointsLabels();
  renderDmmCanvas();
  if (document.getElementById('tab-gallery').classList.contains('active')) loadScreenshots();
}

function applyLanguage(lang) {
  translator.setLang(lang);
  localStorage.setItem('language', translator.lang);
  document.documentElement.lang = translator.lang;
  selLanguage.value = translator.lang;
  window.api.setLanguage(translator.lang);
  I18nCore.applyTranslations(document, t);
  refreshDynamicTexts();
}

selLanguage.addEventListener('change', () => applyLanguage(selLanguage.value));
applyLanguage(translator.lang);

// ==========================================
// THEME AND KEYBOARD SHORTCUTS (see shortcuts.js)
// ==========================================
function applyTheme(theme) {
  theme = Shortcuts.normalizeTheme(theme);
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('theme', theme);
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
}

applyTheme(localStorage.getItem('theme'));
document.getElementById('btnTheme').addEventListener('click', toggleTheme);

// Frequency unit, cycled by the button next to the measurement row. Hertz
// first: a multiple truncates digits the measurement actually carries.
const FREQ_UNITS = ['Hz', 'kHz', 'MHz'];
let freqUnit = FREQ_UNITS.includes(localStorage.getItem('freqUnit'))
  ? localStorage.getItem('freqUnit')
  : 'Hz';

function applyFreqUnit(unit) {
  freqUnit = FREQ_UNITS.includes(unit) ? unit : 'Hz';
  localStorage.setItem('freqUnit', freqUnit);
  const btn = document.getElementById('btnFreqUnit');
  if (btn) btn.innerText = freqUnit;
  updateScopeReadouts();
}

function cycleFreqUnit() {
  applyFreqUnit(FREQ_UNITS[(FREQ_UNITS.indexOf(freqUnit) + 1) % FREQ_UNITS.length]);
}

const btnFreqUnit = document.getElementById('btnFreqUnit');
if (btnFreqUnit) {
  btnFreqUnit.innerText = freqUnit;
  btnFreqUnit.addEventListener('click', cycleFreqUnit);
}

const SHORTCUT_ACTIONS = {
  'tab-dmm': () => onTabClick('dmm'),
  'tab-scope': () => onTabClick('scope'),
  'tab-generator': () => onTabClick('generator'),
  'scope-run': () => document.getElementById('btnScopeRun').click(),
  'scope-auto': () => document.getElementById('btnScopeAuto')?.click(),
  'scope-cursors': () => chkCursors.click(),
  'scope-capture': takeCapture,
  'dmm-hold': () => btnDmmHold?.click(),
  'dmm-rel': () => document.getElementById('btnDmmRel')?.click(),
  theme: toggleTheme,
  help: () => showToast(t('toast.shortcuts'), 6000)
};

document.addEventListener('keydown', (e) => {
  if (fwModalOverlay && !fwModalOverlay.hidden) return;
  const el = e.target;
  // Space activates a focused button or checkbox natively: leave it alone there
  const isControl = el && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName);
  const isTextField = el && (/^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(checkbox|range|button)$/.test(el.type)));
  const typing = el && (isTextField || el.isContentEditable || (e.key === ' ' && isControl));
  const activeTab = document.querySelector('.nav-item.active');
  const action = Shortcuts.actionForKey({
    key: e.key, tab: activeTab ? activeTab.dataset.tab : '', typing: !!typing,
    ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey
  });
  if (!action) return;
  e.preventDefault();
  SHORTCUT_ACTIONS[action]();
});

// ==========================================
// OPENSCOPE v2026.11.5 EXTENSIONS
// ==========================================

let liveGenRunning = false;
let liveGenFreq = 1000;
let liveGenWave = 0;
let liveGenAmp = 33; // tenths of volt (33 = 3.3V)
let liveGenDuty = 50;

function drawDdsPreview(wave, duty = 50) {
  const cvs = document.getElementById('ddsPreviewCanvas');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width;
  const h = cvs.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle center dotted baseline
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Violet waveform trace (OpenScope gen-1 style)
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const cycles = 2.5;
  const padY = 9;
  const amp = (h / 2) - padY;
  const d = Math.max(0.05, Math.min(0.95, duty / 100));

  for (let x = 0; x < w; x++) {
    const phase = ((x / w) * cycles) % 1;
    let yNorm = 0;
    switch (wave) {
      case 1: // Square
        yNorm = phase < d ? 1 : -1;
        break;
      case 2: // Sawtooth
        yNorm = 2 * phase - 1;
        break;
      case 3: // Half sine
        yNorm = phase < 0.5 ? Math.sin(phase * 2 * Math.PI) : 0;
        break;
      case 4: // Full wave
        yNorm = Math.abs(Math.sin(phase * Math.PI)) * 2 - 1;
        break;
      case 9: // DC
        yNorm = 0.65;
        break;
      case 13: // Triangle
        yNorm = phase < 0.5 ? (4 * phase - 1) : (3 - 4 * phase);
        break;
      case 14: // Noise
        yNorm = Math.sin(x * 1.7) * Math.cos(x * 0.9);
        break;
      default: // Sine & others
        yNorm = Math.sin(phase * 2 * Math.PI);
        break;
    }
    const py = h / 2 - yNorm * amp;
    if (x === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }
  ctx.stroke();
  renderMiniGenPreview();
}

function updateLiveGenUI(running, freq, wave, amp) {
  liveGenRunning = running;
  liveGenFreq = freq;
  liveGenWave = wave;
  liveGenAmp = amp;

  const btnToggle = document.getElementById('btnLiveGenToggle');
  const powerCard = document.getElementById('ddsPowerCard');
  if (powerCard) {
    powerCard.classList.toggle('active', running);
  }
  if (typeof updateMiniDevicePanel === 'function') updateMiniDevicePanel();
  if (btnToggle) {
    btnToggle.innerText = running ? t('dds.output_on') : t('dds.output_off');
  }
  drawDdsPreview(wave, liveGenDuty);

  const selWave = document.getElementById('selLiveGenWave');
  if (selWave && wave >= 0 && wave <= 15) {
    selWave.value = String(wave);
  }
  const matchedPreset = DDS_WAVE_TO_PRESET[wave];
  if (matchedPreset) {
    document.querySelectorAll('.btn-preset').forEach(b => {
      b.classList.toggle('active', b.dataset.preset === matchedPreset);
    });
  }

  const numFreq = document.getElementById('numLiveGenFreq');
  const lblFreq = document.getElementById('lblLiveGenFreq');
  if (numFreq) numFreq.value = freq;
  if (lblFreq) {
    if (freq >= 1000000) lblFreq.innerText = `${(freq / 1000000).toFixed(3)} MHz`;
    else if (freq >= 1000) lblFreq.innerText = `${(freq / 1000).toFixed(1)} kHz`;
    else lblFreq.innerText = `${freq} Hz`;
  }

  const rngAmp = document.getElementById('rngLiveGenAmp');
  const lblAmp = document.getElementById('lblLiveGenAmp');
  if (rngAmp) rngAmp.value = amp;
  if (lblAmp) lblAmp.innerText = `${(amp / 10).toFixed(1)} V`;
}

const btnLiveGenToggle = document.getElementById('btnLiveGenToggle');
if (btnLiveGenToggle) {
  btnLiveGenToggle.addEventListener('click', () => {
    liveGenRunning = !liveGenRunning;
    const cmd = liveGenRunning ? 'GEN:RUN\n' : 'GEN:STOP\n';
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(cmd);
    }
    updateLiveGenUI(liveGenRunning, liveGenFreq, liveGenWave, liveGenAmp);
  });
}

const selLiveGenWave = document.getElementById('selLiveGenWave');
if (selLiveGenWave) {
  selLiveGenWave.addEventListener('change', (e) => {
    const wave = parseInt(e.target.value, 10);
    liveGenWave = wave;
    drawDdsPreview(wave, liveGenDuty);
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`GEN:WAVE:${wave}\n`);
    }
  });
}

const btnLiveGenSetFreq = document.getElementById('btnLiveGenSetFreq');
const numLiveGenFreq = document.getElementById('numLiveGenFreq');
if (btnLiveGenSetFreq && numLiveGenFreq) {
  btnLiveGenSetFreq.addEventListener('click', () => {
    const hz = Math.max(1, Math.min(2000000, parseInt(numLiveGenFreq.value, 10) || 1000));
    liveGenFreq = hz;
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`GEN:FREQ:${hz}\n`);
    }
    const lblFreq = document.getElementById('lblLiveGenFreq');
    if (lblFreq) {
      if (hz >= 1000000) lblFreq.innerText = `${(hz / 1000000).toFixed(3)} MHz`;
      else if (hz >= 1000) lblFreq.innerText = `${(hz / 1000).toFixed(1)} kHz`;
      else lblFreq.innerText = `${hz} Hz`;
    }
  });
}

document.querySelectorAll('[data-gen-freq]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-gen-freq]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const hz = parseInt(btn.dataset.genFreq, 10);
    if (numLiveGenFreq) numLiveGenFreq.value = hz;
    liveGenFreq = hz;
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`GEN:FREQ:${hz}\n`);
    }
    const lblFreq = document.getElementById('lblLiveGenFreq');
    if (lblFreq) {
      if (hz >= 1000000) lblFreq.innerText = `${(hz / 1000000).toFixed(3)} MHz`;
      else if (hz >= 1000) lblFreq.innerText = `${(hz / 1000).toFixed(1)} kHz`;
      else lblFreq.innerText = `${hz} Hz`;
    }
  });
});

const rngLiveGenAmp = document.getElementById('rngLiveGenAmp');
if (rngLiveGenAmp) {
  rngLiveGenAmp.addEventListener('input', (e) => {
    const tenths = parseInt(e.target.value, 10);
    liveGenAmp = tenths;
    const lblAmp = document.getElementById('lblLiveGenAmp');
    if (lblAmp) lblAmp.innerText = `${(tenths / 10).toFixed(1)} V`;
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`GEN:AMP:${tenths}\n`);
    }
  });
}

const rngLiveGenDuty = document.getElementById('rngLiveGenDuty');
if (rngLiveGenDuty) {
  rngLiveGenDuty.addEventListener('input', (e) => {
    const duty = parseInt(e.target.value, 10);
    liveGenDuty = duty;
    drawDdsPreview(liveGenWave, duty);
    const lblDuty = document.getElementById('lblLiveGenDuty');
    if (lblDuty) lblDuty.innerText = `${duty} %`;
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`GEN:DUTY:${duty}\n`);
    }
  });
}

drawDdsPreview(liveGenWave, liveGenDuty);

function sendLiveGenSweep() {
  const selSweep = document.getElementById('selLiveGenSweepMode');
  const numMs = document.getElementById('numLiveGenSweepMs');
  const numStart = document.getElementById('numLiveGenSweepStart');
  const numStop = document.getElementById('numLiveGenSweepStop');
  const selFm = document.getElementById('selLiveGenFmMode');
  const mode = Math.max(0, Math.min(2, parseInt(selSweep?.value, 10) || 0));
  const ms = Math.max(1, Math.min(9999, parseInt(numMs?.value, 10) || 1000));
  const start = Math.max(1, Math.min(2000000, parseInt(numStart?.value, 10) || 100));
  const stop = Math.max(1, Math.min(2000000, parseInt(numStop?.value, 10) || 10000));
  if (numMs) numMs.value = ms;
  if (numStart) numStart.value = start;
  if (numStop) numStop.value = stop;
  if (mode > 0 && selFm) selFm.value = '0';
  if (window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`GEN:SWEEP:${mode},${ms},${start},${stop}\n`);
  }
}

function sendLiveGenFm() {
  const selFm = document.getElementById('selLiveGenFmMode');
  const selWave = document.getElementById('selLiveGenFmWave');
  const numHz = document.getElementById('numLiveGenFmFreq');
  const selSweep = document.getElementById('selLiveGenSweepMode');
  const mode = Math.max(0, Math.min(1, parseInt(selFm?.value, 10) || 0));
  const wave = Math.max(0, Math.min(2, parseInt(selWave?.value, 10) || 0));
  const hz = Math.max(1, Math.min(10, parseInt(numHz?.value, 10) || 5));
  if (numHz) numHz.value = hz;
  if (mode > 0 && selSweep) selSweep.value = '0';
  if (window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`GEN:FM:${mode},${wave},${hz}\n`);
  }
}

document.getElementById('selLiveGenSweepMode')?.addEventListener('change', sendLiveGenSweep);
document.getElementById('btnLiveGenSweepApply')?.addEventListener('click', sendLiveGenSweep);
document.getElementById('selLiveGenFmMode')?.addEventListener('change', sendLiveGenFm);
document.getElementById('selLiveGenFmWave')?.addEventListener('change', sendLiveGenFm);
document.getElementById('btnLiveGenFmApply')?.addEventListener('click', sendLiveGenFm);

// Live Bode Plot
const bodeCanvas = document.getElementById('bodeCanvas');
const bodeCtx = bodeCanvas ? bodeCanvas.getContext('2d') : null;
const bodeState = { running: false, startHz: 100, stopHz: 100000, steps: 40, points: [] };

function renderBodePlot() {
  if (!bodeCanvas || !bodeCtx) return;
  const w = bodeCanvas.width;
  const h = bodeCanvas.height;
  bodeCtx.fillStyle = '#030610';
  bodeCtx.fillRect(0, 0, w, h);

  const padL = 48;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const pw = w - padL - padR;
  const gap = 14;
  const gainH = Math.floor((h - padT - padB - gap) / 2);
  const phaseTop = padT + gainH + gap;
  const phaseH = h - padB - phaseTop;

  // Grids
  bodeCtx.strokeStyle = 'rgba(0, 242, 254, 0.14)';
  bodeCtx.lineWidth = 1;
  bodeCtx.strokeRect(padL, padT, pw, gainH);
  bodeCtx.strokeRect(padL, phaseTop, pw, phaseH);

  // 0 dB & 0 deg reference lines
  const y0Db = padT + ((20 - 0) / 80) * gainH;
  const y0Deg = phaseTop + phaseH / 2;
  bodeCtx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  bodeCtx.beginPath();
  bodeCtx.moveTo(padL, y0Db);
  bodeCtx.lineTo(padL + pw, y0Db);
  bodeCtx.moveTo(padL, y0Deg);
  bodeCtx.lineTo(padL + pw, y0Deg);
  bodeCtx.stroke();

  // Axis labels
  bodeCtx.fillStyle = '#94a3b8';
  bodeCtx.font = '10px Cascadia Code, monospace';
  bodeCtx.fillText('+20dB', 4, padT + 9);
  bodeCtx.fillText('  0dB', 4, y0Db + 3);
  bodeCtx.fillText('-60dB', 4, padT + gainH - 2);
  bodeCtx.fillText('+180°', 4, phaseTop + 9);
  bodeCtx.fillText('  0°', 4, y0Deg + 3);
  bodeCtx.fillText('-180°', 4, phaseTop + phaseH - 2);
  bodeCtx.fillText(`${bodeState.startHz} Hz`, padL, h - 6);
  const stopLabel = `${bodeState.stopHz} Hz`;
  bodeCtx.fillText(stopLabel, padL + pw - stopLabel.length * 6, h - 6);

  if (!bodeState.points.length) return;
  const loLog = Math.log10(Math.max(1, bodeState.startHz));
  const hiLog = Math.log10(Math.max(bodeState.startHz + 1, bodeState.stopHz));
  const spanLog = Math.max(0.001, hiLog - loLog);
  const xFor = (hz) => padL + (Math.max(0, Math.min(1, (Math.log10(Math.max(1, hz)) - loLog) / spanLog))) * pw;
  const yGain = (db) => padT + ((20 - Math.max(-60, Math.min(20, db))) / 80) * gainH;
  const yPhase = (deg) => phaseTop + ((180 - Math.max(-180, Math.min(180, deg))) / 360) * phaseH;

  // Gain curve (cyan)
  bodeCtx.strokeStyle = '#38bdf8';
  bodeCtx.lineWidth = 2;
  bodeCtx.beginPath();
  bodeState.points.forEach((pt, idx) => {
    const x = xFor(pt.freqHz);
    const y = yGain(pt.gainDb);
    if (idx === 0) bodeCtx.moveTo(x, y);
    else bodeCtx.lineTo(x, y);
  });
  bodeCtx.stroke();

  // Phase curve (amber)
  bodeCtx.strokeStyle = '#fbbf24';
  bodeCtx.lineWidth = 2;
  bodeCtx.beginPath();
  bodeState.points.forEach((pt, idx) => {
    const x = xFor(pt.freqHz);
    const y = yPhase(pt.phaseDeg);
    if (idx === 0) bodeCtx.moveTo(x, y);
    else bodeCtx.lineTo(x, y);
  });
  bodeCtx.stroke();
}

function handleBodeTelemetry(b) {
  const lbl = document.getElementById('lblBodeStatus');
  if (b.type === 'start') {
    bodeState.running = true;
    bodeState.startHz = b.startHz;
    bodeState.stopHz = b.stopHz;
    bodeState.steps = b.steps;
    bodeState.points = [];
    if (lbl) lbl.textContent = t('scope.bode_running', { done: 0, total: b.steps });
    renderBodePlot();
  } else if (b.type === 'point') {
    bodeState.running = true;
    bodeState.points.push(b);
    if (lbl) lbl.textContent = t('scope.bode_running', { done: b.step + 1, total: b.total });
    renderBodePlot();
  } else if (b.type === 'done') {
    bodeState.running = false;
    if (lbl) lbl.textContent = bodeState.points.length ? t('scope.bode_done', { count: bodeState.points.length }) : t('scope.bode_idle');
    renderBodePlot();
  }
}

document.getElementById('btnBodeStart')?.addEventListener('click', () => {
  const startHz = Math.max(1, Math.min(2000000, parseInt(document.getElementById('numBodeStart')?.value, 10) || 100));
  const stopHz = Math.max(1, Math.min(2000000, parseInt(document.getElementById('numBodeStop')?.value, 10) || 100000));
  const steps = Math.max(2, Math.min(128, parseInt(document.getElementById('numBodeSteps')?.value, 10) || 40));
  bodeState.startHz = startHz;
  bodeState.stopHz = stopHz;
  bodeState.steps = steps;
  bodeState.points = [];
  renderBodePlot();
  if (window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`BODE:START:${startHz},${stopHz},${steps}\n`);
  }
});

document.getElementById('btnBodeStop')?.addEventListener('click', () => {
  if (window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand('BODE:STOP\n');
  }
});

document.getElementById('btnBodeCsv')?.addEventListener('click', async () => {
  if (!bodeState.points.length) return;
  const rows = ['step,freq_hz,gain_db,phase_deg'];
  bodeState.points.forEach((p) => rows.push(`${p.step},${p.freqHz},${p.gainDb.toFixed(1)},${p.phaseDeg.toFixed(1)}`));
  const res = await window.api.saveCsv('Bode_Plot.csv', rows.join('\n') + '\n');
  if (res && res.success) showToast(t('toast.csv_saved', { path: res.filePath }));
});

renderBodePlot();

// Remote Keypad
const btnSidebarRemoteToggle = document.getElementById('btnSidebarRemoteToggle');
if (btnSidebarRemoteToggle) {
  btnSidebarRemoteToggle.addEventListener('click', () => {
    const box = document.getElementById('sidebarRemoteBox');
    const caret = document.getElementById('sidebarRemoteCaret');
    if (!box) return;
    const collapsed = box.classList.toggle('is-collapsed');
    if (caret) caret.textContent = collapsed ? '▸' : '▾';
  });
}

let lastMiniDmmMode = 'AUTO';
let lastMiniDmmVal = '--';
let lastMiniDmmUnit = '';
let lastMiniCmdTimer = null;
let lastMiniCmdText = '';

function updateMiniDevicePanel(opts = {}) {
  if (opts.dmmMode !== undefined) lastMiniDmmMode = String(opts.dmmMode || 'AUTO').toUpperCase();
  if (opts.dmmVal !== undefined) lastMiniDmmVal = String(opts.dmmVal || '--');
  if (opts.dmmUnit !== undefined) lastMiniDmmUnit = String(opts.dmmUnit || '');

  const modeEl = document.getElementById('miniLcdMode');
  const valEl = document.getElementById('miniLcdValue');
  const subEl = document.getElementById('miniLcdSub');
  const dotEl = document.getElementById('miniLcdDot');
  if (!modeEl || !valEl || !subEl) return;

  const activeNav = document.querySelector('.nav-item.active');
  const tab = activeNav ? activeNav.dataset.tab : 'dmm';
  if (dotEl) dotEl.classList.toggle('connected', Boolean(isLiveSerialConnected));

  const setActive = (id, on) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('is-active', Boolean(on));
  };

  const overlayEl = document.getElementById('miniLcdOverlay');
  const barFillEl = document.getElementById('miniLcdBarFill');
  const isScope = tab === 'scope';
  const isGen = tab === 'generator';
  const isDmm = !isScope && !isGen;
  if (overlayEl) {
    overlayEl.classList.toggle('is-canvas-live', isScope || isGen);
    overlayEl.classList.toggle('is-scope-live', isScope);
  }

  setActive('miniBncCh1', isScope && liveScopeMeta.ch1En);
  setActive('miniBncCh2', isScope && liveScopeMeta.ch2En);
  setActive('miniBncGen', Boolean(liveGenRunning) || isGen);

  const is10A = lastMiniDmmMode === 'DCA' || lastMiniDmmMode === 'ACA' || lastMiniDmmMode === 'AC_HI_CURR' || lastMiniDmmMode === 'DC_HI_CURR';
  const isMa = lastMiniDmmMode === 'DCMA' || lastMiniDmmMode === 'ACMA' || lastMiniDmmMode === 'AC_LO_CURR' || lastMiniDmmMode === 'DC_LO_CURR';
  setActive('miniJack10A', isDmm && is10A);
  setActive('miniJackMA', isDmm && isMa);
  setActive('miniJackV', isDmm && !is10A && !isMa);
  setActive('miniJackCOM', isDmm);

  if (isScope) {
    modeEl.textContent = `SCOPE ${liveScopeMeta.tb || ''}`.trim();
    const fText = liveScopeMeta.f1 > 0 ? `${liveScopeMeta.f1} Hz` : (liveScopeMeta.running ? 'RUN' : 'HOLD');
    valEl.textContent = fText;
    subEl.textContent = lastMiniCmdText || `${liveScopeMeta.v1 || '1V'} | ${liveScopeMeta.v2 || '1V'}`;
  } else if (isGen) {
    const f = liveGenFreq || 1000;
    const fLabel = f >= 1000000
      ? `${(f / 1000000).toFixed(f % 1000000 === 0 ? 0 : 1)}MHz`
      : (f >= 1000 ? `${(f / 1000).toFixed(f % 1000 === 0 ? 0 : 1)}kHz` : `${f}Hz`);
    modeEl.textContent = `${liveGenRunning ? 'DDS · ON' : 'DDS · OFF'} ${fLabel}`;
    valEl.textContent = fLabel;
    subEl.textContent = lastMiniCmdText || `${((liveGenAmp || 33) / 10).toFixed(1)} Vpp`;
    renderMiniGenPreview();
  } else {
    modeEl.textContent = `DMM · ${lastMiniDmmMode || 'AUTO'}`;
    valEl.textContent = `${lastMiniDmmVal || '--'} ${lastMiniDmmUnit || ''}`.trim();
    subEl.textContent = lastMiniCmdText || (is10A ? '10A + COM' : (isMa ? 'mA + COM' : 'VΩ + COM'));
    if (barFillEl) {
      const num = parseFloat(String(lastMiniDmmVal || '').replace(',', '.'));
      let pct = 0;
      if (Number.isFinite(num) && Math.abs(num) > 0) {
        const abs = Math.abs(num);
        const top = abs < 1 ? Math.pow(10, Math.floor(Math.log10(abs))) * 10 : Math.max(1, Math.pow(10, Math.ceil(Math.log10(abs))));
        pct = Math.max(4, Math.min(100, (abs / top) * 100));
      }
      barFillEl.style.width = `${pct.toFixed(1)}%`;
    }
  }
}

function renderMiniGenPreview() {
  const overlayEl = document.getElementById('miniLcdOverlay');
  const miniCanvas = document.getElementById('miniLcdScopeCanvas');
  if (!overlayEl || !miniCanvas) return;
  if (!overlayEl.classList.contains('is-canvas-live') || overlayEl.classList.contains('is-scope-live')) return;
  const ctx = miniCanvas.getContext('2d');
  if (!ctx) return;
  const w = miniCanvas.width;
  const h = miniCanvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = liveGenRunning ? '#a78bfa' : 'rgba(167, 139, 250, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const cycles = 2.5;
  const padY = 14;
  const amp = (h / 2) - padY;
  const d = Math.max(0.05, Math.min(0.95, (liveGenDuty || 50) / 100));
  for (let x = 0; x < w; x++) {
    const phase = ((x / w) * cycles) % 1;
    let yNorm = 0;
    switch (liveGenWave) {
      case 1: yNorm = phase < d ? 1 : -1; break;
      case 2: yNorm = 2 * phase - 1; break;
      case 3: yNorm = phase < 0.5 ? Math.sin(phase * 2 * Math.PI) : 0; break;
      case 4: yNorm = Math.abs(Math.sin(phase * Math.PI)) * 2 - 1; break;
      case 9: yNorm = 0.65; break;
      case 13: yNorm = phase < 0.5 ? (4 * phase - 1) : (3 - 4 * phase); break;
      case 14: yNorm = Math.sin(x * 1.7) * Math.cos(x * 0.9); break;
      default: yNorm = Math.sin(phase * 2 * Math.PI); break;
    }
    const py = h / 2 - yNorm * amp;
    if (x === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }
  ctx.stroke();
}

function renderMiniScopePreview() {
  const overlayEl = document.getElementById('miniLcdOverlay');
  const miniCanvas = document.getElementById('miniLcdScopeCanvas');
  if (!overlayEl || !miniCanvas || !scopeCanvas) return;
  if (!overlayEl.classList.contains('is-scope-live')) return;
  const miniCtx = miniCanvas.getContext('2d');
  if (!miniCtx) return;
  miniCtx.clearRect(0, 0, miniCanvas.width, miniCanvas.height);
  miniCtx.drawImage(scopeCanvas, 0, 0, miniCanvas.width, miniCanvas.height);
}

function flashMiniCmdText(text) {
  lastMiniCmdText = text;
  updateMiniDevicePanel();
  if (lastMiniCmdTimer) clearTimeout(lastMiniCmdTimer);
  lastMiniCmdTimer = setTimeout(() => {
    lastMiniCmdText = '';
    updateMiniDevicePanel();
  }, 1800);
}

const btnMiniPowerDummy = document.getElementById('btnMiniPowerDummy');
if (btnMiniPowerDummy) {
  btnMiniPowerDummy.addEventListener('click', () => {
    flashMiniCmdText('Power (Hardware)');
  });
}

const REMOTE_LONG_PRESS_KEYS = new Set(['MOVE', 'F2', 'F3', 'F4', 'CH1', 'AUTO', 'SAVE']);
const chkRemoteLongPress = document.getElementById('chkRemoteLongPress');
if (chkRemoteLongPress) {
  chkRemoteLongPress.addEventListener('change', () => {
    const box = document.getElementById('sidebarRemoteBox');
    if (box) box.classList.toggle('long-press-active', chkRemoteLongPress.checked);
  });
}

document.querySelectorAll('.btn-remote-key[data-key]').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.key;
    const chk = document.getElementById('chkRemoteLongPress');
    const useLong = Boolean(chk && chk.checked && REMOTE_LONG_PRESS_KEYS.has(key));
    const targetKey = useLong ? `${key}_LONG` : key;
    flashMiniCmdText(`KEY:${targetKey}`);
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand(`KEY:${targetKey}\n`);
      showToast(`KEY:${targetKey}`);
    }
  });
});

updateMiniDevicePanel();

const btnKeypadShot = document.getElementById('btnKeypadShot');
if (btnKeypadShot) {
  btnKeypadShot.addEventListener('click', () => {
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand('SHOT\n');
      showToast(t('toast.shot_saving'));
    }
  });
}

const btnRemoteScreenshot = document.getElementById('btnRemoteScreenshot');
if (btnRemoteScreenshot) {
  btnRemoteScreenshot.addEventListener('click', () => {
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand('SHOT\n');
      showToast(t('toast.shot_saving'));
    }
  });
}

const btnKeypadRunStop = document.getElementById('btnKeypadRunStop');
if (btnKeypadRunStop) {
  btnKeypadRunStop.addEventListener('click', () => {
    document.getElementById('btnScopeRun')?.click();
  });
}

const scopeHwState = {
  coup1: true,
  coup2: true,
  trigMode: 0,
  trigSrc: 1,
  trigEdge: 0,
  trigLevel: 128
};

function applyHardwareScopeState(sc) {
  scopeHwState.coup1 = sc.coup1;
  scopeHwState.coup2 = sc.coup2;
  scopeHwState.trigMode = sc.trigMode;
  scopeHwState.trigSrc = sc.trigSrc;
  scopeHwState.trigEdge = sc.trigEdge;
  scopeHwState.trigLevel = sc.trigLevel;

  const selMode = document.getElementById('selScopeTrigMode');
  const selSrc = document.getElementById('selScopeTrigSrc');
  const selEdge = document.getElementById('selScopeTrigEdge');
  const btnC1 = document.getElementById('btnScopeCoup1');
  const btnC2 = document.getElementById('btnScopeCoup2');
  const chk1 = document.getElementById('chkCh1');
  const chk2 = document.getElementById('chkCh2');
  const btnRun = document.getElementById('btnScopeRun');

  if (selMode) selMode.value = String(sc.trigMode);
  if (selSrc) selSrc.value = String(sc.trigSrc);
  if (selEdge) selEdge.value = String(sc.trigEdge);
  if (btnC1) btnC1.innerText = sc.coup1 ? 'CH1 DC' : 'CH1 AC';
  if (btnC2) btnC2.innerText = sc.coup2 ? 'CH2 DC' : 'CH2 AC';
  if (chk1) chk1.checked = sc.en1;
  if (chk2) chk2.checked = sc.en2;
  if (typeof scopeRunning !== 'undefined') {
    scopeRunning = sc.running;
  }
  if (btnRun) {
    btnRun.innerText = sc.running ? 'STOP' : 'RUN';
    btnRun.style.color = sc.running ? '' : '#ef4444';
  }
}

function sendScopeTrigUpdate() {
  if (!isLiveSerialConnected || !window.api || !window.api.sendDmmCommand) return;
  const selMode = document.getElementById('selScopeTrigMode');
  const selSrc = document.getElementById('selScopeTrigSrc');
  const selEdge = document.getElementById('selScopeTrigEdge');
  const mode = selMode ? Number(selMode.value) : scopeHwState.trigMode;
  const src = selSrc ? Number(selSrc.value) : scopeHwState.trigSrc;
  const edge = selEdge ? Number(selEdge.value) : scopeHwState.trigEdge;
  window.api.sendDmmCommand(`SCOPE:TRIG:${mode},${src},${edge},${scopeHwState.trigLevel}\n`);
}

['selScopeTrigMode', 'selScopeTrigSrc', 'selScopeTrigEdge'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', sendScopeTrigUpdate);
});

document.getElementById('btnScopeCoup1')?.addEventListener('click', () => {
  scopeHwState.coup1 = !scopeHwState.coup1;
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`SCOPE:COUP:1,${scopeHwState.coup1 ? 1 : 0}\n`);
  }
});

document.getElementById('btnScopeCoup2')?.addEventListener('click', () => {
  scopeHwState.coup2 = !scopeHwState.coup2;
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`SCOPE:COUP:2,${scopeHwState.coup2 ? 1 : 0}\n`);
  }
});

document.getElementById('chkCh1')?.addEventListener('change', (e) => {
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`SCOPE:CH:1,${e.target.checked ? 1 : 0}\n`);
  }
});

document.getElementById('chkCh2')?.addEventListener('change', (e) => {
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand(`SCOPE:CH:2,${e.target.checked ? 1 : 0}\n`);
  }
});

document.getElementById('btnRemoteSettings')?.addEventListener('click', () => {
  if (isLiveSerialConnected && window.api && window.api.sendDmmCommand) {
    window.api.sendDmmCommand('MODE:SETTINGS\n');
  }
});

const btnLiveGenActivateArbt = document.getElementById('btnLiveGenActivateArbt');
if (btnLiveGenActivateArbt) {
  btnLiveGenActivateArbt.addEventListener('click', () => {
    if (window.api && window.api.sendDmmCommand) {
      window.api.sendDmmCommand('GEN:WAVE:15\n');
      window.api.sendDmmCommand('GEN:RUN\n');
      showToast(t('toast.arbt_active'));
      liveGenRunning = true;
      liveGenWave = 15;
      updateLiveGenUI(liveGenRunning, liveGenFreq, liveGenWave, liveGenAmp);
    }
  });
}

// ==========================================
// IN-APP GITHUB UPDATER
// ==========================================
let pendingUpdateAsset = null;
let updateDownloading = false;
const btnCheckUpdates = document.getElementById('btnCheckUpdates');

async function runUpdateCheck(silent = false) {
  if (!window.api || !window.api.checkForUpdates || updateDownloading) return;
  if (!silent && btnCheckUpdates) {
    btnCheckUpdates.innerText = t('updater.checking');
  }
  try {
    const info = await window.api.checkForUpdates();
    if (info && info.available && info.asset) {
      pendingUpdateAsset = info.asset;
      if (btnCheckUpdates) {
        btnCheckUpdates.innerText = t('updater.install_btn', { version: info.latestVersion });
        btnCheckUpdates.style.background = 'linear-gradient(135deg, #10b981, #059669)';
        btnCheckUpdates.style.color = '#fff';
        btnCheckUpdates.style.borderColor = '#10b981';
      }
      showToast(t('updater.available', { version: info.latestVersion }), 6000);
    } else {
      pendingUpdateAsset = null;
      if (btnCheckUpdates) {
        btnCheckUpdates.innerText = t('updater.check');
      }
      if (!silent) {
        showToast(t('updater.up_to_date', { version: info ? info.currentVersion : '1.1.0' }));
      }
    }
  } catch (err) {
    if (btnCheckUpdates) btnCheckUpdates.innerText = t('updater.check');
    if (!silent) showToast(t('updater.error', { message: err.message || 'Network' }));
  }
}

if (btnCheckUpdates) {
  btnCheckUpdates.addEventListener('click', async () => {
    if (updateDownloading) return;
    if (pendingUpdateAsset && window.api && window.api.installUpdate) {
      updateDownloading = true;
      btnCheckUpdates.innerText = t('updater.downloading', { percent: 0 });
      try {
        await window.api.installUpdate(pendingUpdateAsset);
      } catch (err) {
        updateDownloading = false;
        showToast(t('updater.error', { message: err.message || 'Install' }));
        btnCheckUpdates.innerText = t('updater.check');
      }
    } else {
      await runUpdateCheck(false);
    }
  });
}

if (window.api && window.api.onUpdateProgress) {
  window.api.onUpdateProgress((percent) => {
    if (btnCheckUpdates && updateDownloading) {
      btnCheckUpdates.innerText = t('updater.downloading', { percent });
    }
  });
}

if (window.api && window.api.getAppVersion) {
  window.api.getAppVersion().then((version) => {
    const metaVersionEl = document.getElementById('metaAppVersion');
    if (metaVersionEl && version) {
      metaVersionEl.textContent = `v${version} • 2C23T Companion`;
    }
  }).catch(() => {});
}

// Silent background check 4s after launch
setTimeout(() => runUpdateCheck(true), 4000);

// ==========================================
// 6. UNIVERSAL PRINTER: A4 / PDF & ESC/POS THERMAL (58mm / 80mm)
// ==========================================
const PRINTER_MODE_KEY = 'open2c23t.printerMode';
const PRINTER_PORT_KEY = 'open2c23t.printerPort';
const PRINTER_DENSITY_KEY = 'open2c23t.printerDensity';
const PRINTER_WIDTH_KEY = 'open2c23t.printerWidth';

let currentPrinterMode = localStorage.getItem(PRINTER_MODE_KEY) || 'system';
let lastPrinterPreviewKind = 'dmm';

function setPrinterStatus(text, isError = false) {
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

function getPrinterFwFooter() {
  const fw = (document.getElementById('metaHw')?.textContent || '').replace(/^HW:\s*/i, '').trim();
  return fw && fw !== '--' ? `FNIRSI 2C23T • ${fw}` : 'FNIRSI 2C23T • Open2C23T';
}

function getTargetReportWidth() {
  if (currentPrinterMode === 'system') return 960;
  const selWidth = document.getElementById('selPrinterWidth');
  const v = Number(selWidth ? selWidth.value : (localStorage.getItem(PRINTER_WIDTH_KEY) || 384));
  return v === 576 ? 576 : 384;
}

function buildScopeReceiptCanvas(widthPx = getTargetReportWidth()) {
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
      const py = centerY - ((wave[i] - 128) / ScopeMath.COUNTS_PER_DIV) * divY;
      if (i === 0) c.moveTo(x, py);
      else c.lineTo(x, py);
    }
    c.stroke();
    c.restore();
  };

  if (liveScopeWave1 && liveScopeWave1.length > 1) drawTrace(liveScopeWave1, false, 3, 1.5);
  if (liveScopeWave2 && liveScopeWave2.length > 1) drawTrace(liveScopeWave2, true, 2.5, -1.5);
  if ((!liveScopeWave1 || liveScopeWave1.length < 2) && (!liveScopeWave2 || liveScopeWave2.length < 2) && scopeCanvas) {
    c.drawImage(scopeCanvas, gx + 1, gy + 1, gw - 2, gh - 2);
  }

  y = gy + gh + 22;
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  const tb = liveScopeMeta.tb || '--';
  const stateLabel = liveScopeMeta.running ? 'RUN' : 'HOLD';
  c.fillText(`TB: ${tb}   STATE: ${stateLabel}`, 12, y);
  y += 20;
  c.fillText(`CH1 (solid):  ${liveScopeMeta.v1 || '1V'}`, 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`  Freq: ${document.getElementById('statCh1Freq')?.textContent || '--'}  Vpp: ${document.getElementById('statCh1Vpp')?.textContent || '--'}`, 12, y);
  y += 20;
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  c.fillText(`CH2 (dashed): ${liveScopeMeta.v2 || '1V'}`, 12, y);
  y += 18;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(`  Freq: ${document.getElementById('statCh2Freq')?.textContent || '--'}  Vpp: ${document.getElementById('statCh2Vpp')?.textContent || '--'}`, 12, y);
  y += 24;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 20;
  c.fillText(getPrinterFwFooter(), 12, y);
  return cvs;
}

function buildDmmReceiptCanvas(widthPx = getTargetReportWidth()) {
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

  const mode = lastMiniDmmMode || 'AUTO';
  c.font = 'bold 15px Cascadia Code, Consolas, monospace';
  c.fillText(`MODE: ${mode}`, 12, y);
  y += 56;

  const val = `${lastMiniDmmVal || '--'} ${lastMiniDmmUnit || ''}`.trim();
  c.font = 'bold 42px Cascadia Code, Consolas, monospace';
  c.textAlign = 'center';
  c.fillText(val, VW / 2, y);
  c.textAlign = 'left';
  y += 22;

  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 24;

  const minTxt = document.getElementById('statDmmMin')?.textContent || '--';
  const maxTxt = document.getElementById('statDmmMax')?.textContent || '--';
  const avgTxt = document.getElementById('statDmmAvg')?.textContent || '--';
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  c.fillText(`MIN: ${minTxt}`, 12, y); y += 20;
  c.fillText(`MAX: ${maxTxt}`, 12, y); y += 20;
  c.fillText(`AVG: ${avgTxt}`, 12, y); y += 24;

  c.lineWidth = 2;
  c.beginPath(); c.moveTo(12, y); c.lineTo(VW - 12, y); c.stroke();
  y += 20;
  c.font = '13px Cascadia Code, Consolas, monospace';
  c.fillText(getPrinterFwFooter(), 12, y);
  return cvs;
}

function buildTestReceiptCanvas(widthPx = getTargetReportWidth()) {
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

  // Simple sine wave check pattern
  c.beginPath();
  for (let x = 28; x <= VW - 28; x++) {
    const t = ((x - 28) / (VW - 56)) * Math.PI * 4;
    const py = 148 - Math.sin(t) * 24;
    if (x === 28) c.moveTo(x, py);
    else c.lineTo(x, py);
  }
  c.stroke();

  c.font = '12px Cascadia Code, Consolas, monospace';
  c.fillText('Universal ESC/POS Ready', VW / 2, 188);
  return cvs;
}

function buildGalleryReceiptCanvas(widthPx = getTargetReportWidth()) {
  const imgEl = document.getElementById('previewImage');
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return null;
  const W = widthPx;
  const pad = Math.round(W * 0.03);
  const imgH = Math.round((imgEl.naturalHeight / imgEl.naturalWidth) * (W - pad * 2));
  const H = imgH + 64;
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const c = cvs.getContext('2d');
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#000000';
  c.font = 'bold 14px Cascadia Code, Consolas, monospace';
  const title = document.getElementById('previewTitle')?.textContent || 'Screenshot';
  c.fillText(`2C23T  ${title}`, pad, 20);
  c.drawImage(imgEl, pad, 28, W - pad * 2, imgH);
  c.font = '12px Cascadia Code, Consolas, monospace';
  c.fillText(formatReceiptTimestamp(), pad, H - 12);
  return cvs;
}

function mirrorReceiptPreview(srcCanvas) {
  const prev = document.getElementById('printerPreviewCanvas');
  if (!prev || !srcCanvas) return;
  prev.width = srcCanvas.width;
  prev.height = srcCanvas.height;
  const ctx = prev.getContext('2d');
  ctx.clearRect(0, 0, prev.width, prev.height);
  ctx.drawImage(srcCanvas, 0, 0);
}

function refreshCurrentPrinterPreview() {
  if (lastPrinterPreviewKind === 'gallery') {
    const c = buildGalleryReceiptCanvas();
    if (c) mirrorReceiptPreview(c);
  } else if (lastPrinterPreviewKind === 'scope') {
    mirrorReceiptPreview(buildScopeReceiptCanvas());
  } else if (lastPrinterPreviewKind === 'test') {
    mirrorReceiptPreview(buildTestReceiptCanvas());
  } else {
    mirrorReceiptPreview(buildDmmReceiptCanvas());
  }
}

function setPrinterMode(mode) {
  currentPrinterMode = mode === 'thermal' ? 'thermal' : 'system';
  localStorage.setItem(PRINTER_MODE_KEY, currentPrinterMode);

  const isThermal = currentPrinterMode === 'thermal';
  const sysSec = document.getElementById('printerSystemSection');
  const thmSec = document.getElementById('printerThermalSection');
  const btnSys = document.getElementById('btnPrinterModeSystem');
  const btnThm = document.getElementById('btnPrinterModeThermal');
  const btnTest = document.getElementById('btnPrintTestReceipt');

  if (sysSec) sysSec.hidden = isThermal;
  if (thmSec) thmSec.hidden = !isThermal;
  if (btnSys) btnSys.classList.toggle('active', !isThermal);
  if (btnThm) btnThm.classList.toggle('active', isThermal);
  if (btnTest) btnTest.hidden = !isThermal;
  setPrinterStatus('');
  refreshCurrentPrinterPreview();
}

async function refreshPrinterPorts() {
  const sel = document.getElementById('selPrinterPort');
  if (!sel || !window.api || !window.api.listPrinterPorts) return;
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
    const btPort = res.ports.find((p) => p.isBluetooth || /bluetooth|seriell|serial/i.test(p.label));
    if (btPort) sel.value = btPort.path;
  }
}

async function printReceiptCanvas(srcCanvas, dither = 'threshold', title = 'Open2C23T Lab Report') {
  if (!srcCanvas) {
    setPrinterStatus(t('printer.no_screenshot'), true);
    return;
  }
  mirrorReceiptPreview(srcCanvas);

  if (currentPrinterMode === 'system') {
    const res = await window.api.systemPrintReport({
      title,
      dataUrl: srcCanvas.toDataURL('image/png')
    });
    if (res && res.ok) {
      const msg = t('printer.system_done');
      setPrinterStatus(msg, false);
      showToast(msg);
    } else if (res && res.error && res.error !== 'cancelled') {
      setPrinterStatus(res.error, true);
    }
    return;
  }

  const selPort = document.getElementById('selPrinterPort');
  const selDensity = document.getElementById('selPrinterDensity');
  const port = selPort ? selPort.value : '';
  const density = selDensity ? Number(selDensity.value) : 1;
  if (!port) {
    setPrinterStatus(t('printer.no_port_selected'), true);
    return;
  }
  localStorage.setItem(PRINTER_PORT_KEY, port);
  localStorage.setItem(PRINTER_DENSITY_KEY, String(density));
  setPrinterStatus(t('printer.printing', { port }));

  const ctx = srcCanvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const res = await window.api.printThermalRgba({
    port,
    width: srcCanvas.width,
    height: srcCanvas.height,
    density,
    feedLines: 8,
    dither,
    rgbaBase64: rgbaToBase64(imgData.data)
  });

  if (res && res.ok) {
    const msg = t('printer.done', { bytes: res.bytes });
    setPrinterStatus(msg, false);
    showToast(msg);
  } else {
    setPrinterStatus(res && res.error ? res.error : 'Print error', true);
  }
}

async function openPrinterModal(previewMode = null) {
  const modal = document.getElementById('printerModal');
  if (!modal) return;
  modal.hidden = false;
  const selDensity = document.getElementById('selPrinterDensity');
  if (selDensity) {
    selDensity.value = localStorage.getItem(PRINTER_DENSITY_KEY) || '1';
  }
  const selWidth = document.getElementById('selPrinterWidth');
  if (selWidth) {
    selWidth.value = localStorage.getItem(PRINTER_WIDTH_KEY) || '384';
  }
  const activeNav = document.querySelector('.nav-item.active');
  lastPrinterPreviewKind = previewMode || (activeNav ? activeNav.dataset.tab : 'dmm');
  setPrinterMode(currentPrinterMode);
  await refreshPrinterPorts();
}

document.getElementById('btnOpenPrinterModal')?.addEventListener('click', () => openPrinterModal());
document.getElementById('btnClosePrinterModal')?.addEventListener('click', () => {
  const modal = document.getElementById('printerModal');
  if (modal) modal.hidden = true;
});
document.getElementById('printerModal')?.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'printerModal') {
    e.target.hidden = true;
  }
});
document.getElementById('btnPrinterModeSystem')?.addEventListener('click', () => setPrinterMode('system'));
document.getElementById('btnPrinterModeThermal')?.addEventListener('click', () => setPrinterMode('thermal'));
document.getElementById('btnRefreshPrinterPorts')?.addEventListener('click', () => refreshPrinterPorts());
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
  refreshCurrentPrinterPreview();
});
document.getElementById('btnPrintTestReceipt')?.addEventListener('click', () => {
  lastPrinterPreviewKind = 'test';
  printReceiptCanvas(buildTestReceiptCanvas(), 'threshold', 'Open2C23T Test Print');
});
document.getElementById('btnPrintScopeReceipt')?.addEventListener('click', () => {
  lastPrinterPreviewKind = 'scope';
  printReceiptCanvas(buildScopeReceiptCanvas(), 'threshold', 'Open2C23T Oscilloscope Report');
});
document.getElementById('btnPrintDmmReceipt')?.addEventListener('click', () => {
  lastPrinterPreviewKind = 'dmm';
  printReceiptCanvas(buildDmmReceiptCanvas(), 'threshold', 'Open2C23T Multimeter Report');
});
document.getElementById('btnPrintGalleryReceipt')?.addEventListener('click', () => {
  lastPrinterPreviewKind = 'gallery';
  printReceiptCanvas(buildGalleryReceiptCanvas(), 'floyd-steinberg', 'Open2C23T Screenshot');
});
