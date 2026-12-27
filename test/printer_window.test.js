'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '../src');

function flushMicrotasks() {
  return new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
}

function makeFakeElement(id, tagName = 'div', attrs = {}) {
  const listeners = new Map();
  const classes = new Set();
  const children = [];
  let innerHtmlValue = '';
  const el = {
    id,
    tagName: tagName.toUpperCase(),
    value: attrs.value ?? '',
    hidden: Boolean(attrs.hidden),
    disabled: Boolean(attrs.disabled),
    textContent: attrs.textContent ?? '',
    get innerHTML() { return innerHtmlValue; },
    set innerHTML(val) {
      innerHtmlValue = String(val);
      if (innerHtmlValue === '') children.length = 0;
    },
    width: 384,
    height: 470,
    style: {},
    children,
    attrs: { ...attrs },
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (name, force) => {
        if (force === undefined) {
          if (classes.has(name)) { classes.delete(name); return false; }
          classes.add(name); return true;
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return Boolean(force);
      },
      contains: (name) => classes.has(name)
    },
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent: (event) => {
      const list = listeners.get(event.type) || [];
      for (const fn of list) fn(event);
    },
    click: () => {
      const list = listeners.get('click') || [];
      for (const fn of list) fn({ type: 'click', target: el });
    },
    getAttribute: (name) => el.attrs[name] ?? null,
    setAttribute: (name, val) => { el.attrs[name] = String(val); },
    appendChild: (child) => {
      children.push(child);
      if (el.tagName === 'SELECT' && children.length === 1) {
        el.value = child.value;
      }
      return child;
    },
    getContext: null,
    toDataURL: () => 'data:image/png;base64,TEST'
  };
  return el;
}

function createPrinterWindowSandbox(snapshotOverride = null) {
  const fillTexts = [];
  const lineToCalls = [];
  const thermalCalls = [];
  const systemCalls = [];
  let portScanCount = 0;

  const elements = new Map([
    ['printerModalTitle', makeFakeElement('printerModalTitle', 'h2', { 'data-i18n': 'printer.title', textContent: 'Placeholder' })],
    ['btnPrinterModeSystem', makeFakeElement('btnPrinterModeSystem', 'button')],
    ['btnPrinterModeThermal', makeFakeElement('btnPrinterModeThermal', 'button')],
    ['printerSystemSection', makeFakeElement('printerSystemSection', 'div')],
    ['printerThermalSection', makeFakeElement('printerThermalSection', 'div', { hidden: true })],
    ['selPrinterPort', makeFakeElement('selPrinterPort', 'select')],
    ['btnRefreshPrinterPorts', makeFakeElement('btnRefreshPrinterPorts', 'button')],
    ['btnOpenBtSettings', makeFakeElement('btnOpenBtSettings', 'button')],
    ['selPrinterWidth', makeFakeElement('selPrinterWidth', 'select', { value: '384' })],
    ['selPrinterDensity', makeFakeElement('selPrinterDensity', 'select', { value: '1' })],
    ['printerPreviewCanvas', makeFakeElement('printerPreviewCanvas', 'canvas')],
    ['printerStatusBox', makeFakeElement('printerStatusBox', 'div', { hidden: true })],
    ['btnPrintTestReceipt', makeFakeElement('btnPrintTestReceipt', 'button', { hidden: true })],
    ['btnPrintScopeReceipt', makeFakeElement('btnPrintScopeReceipt', 'button')],
    ['btnPrintDmmReceipt', makeFakeElement('btnPrintDmmReceipt', 'button')],
    ['btnPrintGalleryReceipt', makeFakeElement('btnPrintGalleryReceipt', 'button')]
  ]);

  function makeCanvasCtx(targetCanvas) {
    return {
      fillStyle: '#fff',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      scale: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: (x, y) => { lineToCalls.push([x, y]); },
      stroke: () => {},
      rect: () => {},
      clip: () => {},
      save: () => {},
      restore: () => {},
      setLineDash: () => {},
      drawImage: () => {},
      fillText: (text) => { fillTexts.push(String(text)); },
      getImageData: (_x, _y, w, h) => ({
        data: new Uint8ClampedArray((w || targetCanvas.width || 1) * (h || targetCanvas.height || 1) * 4)
      })
    };
  }

  elements.get('printerPreviewCanvas').getContext = () => makeCanvasCtx(elements.get('printerPreviewCanvas'));

  const i18nNodes = [elements.get('printerModalTitle')];
  const docElAttrs = {};
  const document = {
    title: 'Open2C23T – Print',
    documentElement: {
      setAttribute: (k, v) => { docElAttrs[k] = v; },
      getAttribute: (k) => docElAttrs[k]
    },
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: (selector) => (selector === '[data-i18n]' ? i18nNodes : []),
    createElement: (tag) => {
      const el = makeFakeElement('', tag);
      if (tag.toLowerCase() === 'canvas') {
        el.getContext = () => makeCanvasCtx(el);
      }
      return el;
    }
  };

  const storage = new Map([['language', 'de']]);
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); }
  };

  const api = {
    getPrinterSnapshot: async () => snapshotOverride || ({
      tab: 'dmm',
      lang: 'de',
      theme: 'dark',
      fwFooter: 'FNIRSI 2C23T • HW4.0',
      scope: { tb: '1ms', v1: '1V', v2: '1V', running: true },
      dmm: { mode: 'DCV', val: '5.00', unit: 'V', min: '4.99', max: '5.01', avg: '5.00' },
      gallery: { title: 'Test', dataUrl: null }
    }),
    listPrinterPorts: async () => {
      portScanCount += 1;
      return {
        ok: true,
        ports: [{ path: 'COM14', label: 'COM14 — YHK-MBP-32 (Bluetooth)', isBluetooth: true }]
      };
    },
    printThermalRgba: async (payload) => {
      thermalCalls.push(payload);
      return { ok: true, bytes: 1234 };
    },
    systemPrintReport: async (payload) => {
      systemCalls.push(payload);
      return { ok: true };
    },
    openBluetoothSettings: async () => true,
    onPrinterSetKind: () => {}
  };

  const sandbox = {
    console,
    Date,
    Math,
    URLSearchParams,
    Uint8Array,
    Uint8ClampedArray,
    Array,
    Buffer,
    btoa: (bin) => Buffer.from(bin, 'binary').toString('base64'),
    navigator: { language: 'de-DE' },
    localStorage,
    document,
    Image: class FakeImage {},
    window: {
      location: { search: '' },
      api
    },
    setTimeout,
    clearTimeout
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const rel of [
    'i18n/core.js',
    'i18n/locales/de.js',
    'i18n/locales/fr.js',
    'i18n/locales/en.js',
    'i18n/locales/uk.js',
    'i18n/locales/ru.js',
    'renderer/scope_math.js',
    'renderer/printer_window.js'
  ]) {
    const code = fs.readFileSync(path.join(SRC, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  return {
    sandbox,
    document,
    elements,
    fillTexts,
    lineToCalls,
    thermalCalls,
    systemCalls,
    getPortScanCount: () => portScanCount
  };
}

test('printer_window initializes cleanly, switches tabs, refreshes BT ports, and prints', async () => {
  const env = createPrinterWindowSandbox();
  await flushMicrotasks();

  // 1 & 2. Translations & title applied without throwing
  assert.equal(env.document.title, 'Open2C23T – Laborbericht drucken');
  assert.equal(env.elements.get('printerModalTitle').textContent, 'Laborbericht drucken');

  // 3. Preview canvas rendered lab report content (not blank)
  assert.ok(env.fillTexts.includes('OPEN2C23T LAB REPORT'), 'expected preview canvas to draw report header');

  // 4. Switch to Thermal tab -> updates visibility and refreshes ports
  const scansBefore = env.getPortScanCount();
  env.elements.get('btnPrinterModeThermal').click();
  await flushMicrotasks();

  assert.equal(env.elements.get('printerThermalSection').hidden, false);
  assert.equal(env.elements.get('printerSystemSection').hidden, true);
  assert.equal(env.elements.get('btnPrintTestReceipt').hidden, false);
  assert.ok(env.getPortScanCount() > scansBefore, 'expected switching to thermal mode to refresh ports');

  const portSel = env.elements.get('selPrinterPort');
  assert.equal(portSel.children.length, 1);
  assert.equal(portSel.children[0].value, 'COM14');
  assert.equal(portSel.children[0].textContent, 'COM14 — YHK-MBP-32 (Bluetooth)');
  assert.equal(portSel.value, 'COM14');

  // 5. Thermal test print sends RGBA payload to COM14
  env.elements.get('btnPrintTestReceipt').click();
  await flushMicrotasks();

  assert.equal(env.thermalCalls.length, 1);
  assert.equal(env.thermalCalls[0].port, 'COM14');
  assert.equal(env.thermalCalls[0].width, 384);
  assert.ok(env.thermalCalls[0].rgbaBase64 && env.thermalCalls[0].rgbaBase64.length > 0);

  // 6. Switch back to System tab and print DMM report
  env.elements.get('btnPrinterModeSystem').click();
  await flushMicrotasks();
  env.elements.get('btnPrintDmmReceipt').click();
  await flushMicrotasks();

  assert.equal(env.systemCalls.length, 1);
  assert.ok(env.systemCalls[0].dataUrl.startsWith('data:image/png'));
});

test('printer_window draws live scope waveform trace and app.js converts Uint8Array waves with Array.from', async () => {
  const env = createPrinterWindowSandbox({
    tab: 'scope',
    lang: 'de',
    theme: 'dark',
    fwFooter: 'FNIRSI 2C23T • HW4.0',
    scope: {
      tb: '100N',
      v1: '500M',
      v2: '100M',
      running: true,
      wave1: [128, 180, 76, 128],
      wave2: null,
      offsetCh1: 0,
      offsetCh2: -1.5,
      ch1Freq: '7.762 MHz',
      ch1Vpp: '2.53 Vpp',
      ch2Freq: '0 Hz',
      ch2Vpp: '0.00 Vpp',
      fallbackDataUrl: null
    },
    dmm: { mode: 'AUTO', val: '--', unit: '', min: '--', max: '--', avg: '--' },
    gallery: { title: 'Test', dataUrl: null }
  });
  await flushMicrotasks();

  // Grid lines end on top/bottom grid boundaries (y === 60 or y === 300).
  // Waveform trace for wave1 = [128, 180, 76, 128] hits x = 12 + (1/3)*360 = 132 at an interior y < 180.
  const tracePts = env.lineToCalls.filter(([x, y]) => Math.abs(x - 132) < 0.01 && y !== 60 && y !== 300);
  assert.ok(tracePts.length >= 1, `expected waveform trace lineTo at x=132, got ${JSON.stringify(env.lineToCalls)}`);
  assert.ok(tracePts[0][1] < 180, `expected high sample 180 to draw above center y=180, got ${tracePts[0][1]}`);

  const appJs = fs.readFileSync(path.join(SRC, 'renderer/app.js'), 'utf8');
  assert.ok(appJs.includes('Array.from(liveScopeWave1)'), 'app.js must convert Uint8Array liveScopeWave1 with Array.from');
  assert.ok(appJs.includes('Array.from(liveScopeWave2)'), 'app.js must convert Uint8Array liveScopeWave2 with Array.from');
  assert.ok(!appJs.includes('Array.isArray(liveScopeWave1)'), 'app.js must not guard Uint8Array liveScopeWave1 with Array.isArray');
});
