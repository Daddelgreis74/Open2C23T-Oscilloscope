'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'firmware', 'docs', 'screenshots');
const DOCS_DIR = path.join(ROOT, 'docs');
const IMAGES_DIR = path.join(DOCS_DIR, 'images');

const VERSION = 'v1.6.0';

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
  throw new Error('Neither Chrome nor Edge was found on this machine.');
}

function imgDataUri(filename) {
  const full = path.join(SCREENSHOTS_DIR, filename);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing screenshot: ${full}`);
  }
  const b64 = fs.readFileSync(full).toString('base64');
  return `data:image/png;base64,${b64}`;
}

function keyBadge(label, cls = 'key-blue') {
  return `<span class="key ${cls}">${label}</span>`;
}

const CSS = `
@page {
  size: A4;
  margin: 10mm 11mm;
}
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
html, body {
  font-family: "Segoe UI", Inter, system-ui, -apple-system, sans-serif;
  font-size: 8.5pt;
  line-height: 1.35;
  color: #1e293b;
  background: #ffffff;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}
code {
  font-family: Consolas, "Cascadia Code", monospace;
  font-size: 7.7pt;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 3px;
  padding: 0.5px 3.5px;
  color: #0f172a;
}
.page {
  width: 100%;
}
.page-break {
  page-break-before: always;
  break-before: page;
}

/* Header Banner */
.banner {
  background: linear-gradient(135deg, #0b162a 0%, #163052 100%);
  border-radius: 9px;
  padding: 12px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.banner-title {
  font-size: 16.5pt;
  font-weight: 700;
  color: #5ec2ff;
  letter-spacing: -0.2px;
  line-height: 1.15;
}
.banner-sub {
  font-size: 8.6pt;
  color: #cbd5e1;
  margin-top: 2px;
}
.banner-badge {
  background: #1d4e89;
  border: 1px solid #38bdf8;
  color: #e0f2fe;
  font-weight: 700;
  font-size: 8.4pt;
  padding: 5px 11px;
  border-radius: 999px;
  white-space: nowrap;
}

/* Screenshot Strip */
.shots {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.shot-card {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 4px;
  text-align: center;
}
.shot-card img {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 4px;
  background: #0b1220;
}
.shot-cap {
  font-size: 7.4pt;
  color: #334155;
  font-weight: 600;
  margin-top: 3px;
}

/* Section Heading */
h2 {
  font-size: 10.6pt;
  font-weight: 700;
  color: #0f172a;
  border-bottom: 2px solid #1d4e89;
  padding-bottom: 2.5px;
  margin-top: 8px;
  margin-bottom: 7px;
}

/* Button Layout Grid */
.btn-grid {
  background: linear-gradient(135deg, #0b162a 0%, #163052 100%);
  border-radius: 8px;
  padding: 8px 10px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
  margin-bottom: 7px;
}
.btn-box {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(94, 194, 255, 0.35);
  border-radius: 6px;
  padding: 6px 7px;
  text-align: center;
}
.btn-box-title {
  font-size: 8.5pt;
  font-weight: 700;
  color: #5ec2ff;
  margin-bottom: 2px;
}
.btn-box-sub {
  font-size: 7.4pt;
  color: #e2e8f0;
  line-height: 1.25;
}

/* Callouts */
.callout {
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 8pt;
  line-height: 1.35;
  margin-bottom: 7px;
}
.callout-blue {
  background: #eef6ff;
  border: 1px solid #93c5fd;
  color: #1e3a5f;
}
.callout-red {
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #7f1d1d;
}
.callout-slate {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  color: #1e293b;
}
.callout-title {
  font-weight: 700;
  margin-bottom: 3px;
  font-size: 8.3pt;
}
.callout ul {
  padding-left: 14px;
}
.callout li {
  margin-bottom: 1.5px;
}

/* Key Badges */
.key {
  display: inline-block;
  font-weight: 700;
  font-size: 7.3pt;
  padding: 1px 5px;
  border-radius: 4px;
  line-height: 1.25;
  white-space: nowrap;
  vertical-align: middle;
}
.key-blue {
  background: #dbeafe;
  border: 1px solid #60a5fa;
  color: #1e3a8a;
}
.key-amber {
  background: #fef3c7;
  border: 1px solid #f59e0b;
  color: #78350f;
}
.key-green {
  background: #dcfce7;
  border: 1px solid #4ade80;
  color: #14532d;
}
.key-violet {
  background: #ede9fe;
  border: 1px solid #a78bfa;
  color: #4c1d95;
}
.key-gray {
  background: #f1f5f9;
  border: 1px solid #94a3b8;
  color: #1e293b;
}

/* Tables */
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 7px;
  font-size: 7.9pt;
}
th, td {
  border: 1px solid #cbd5e1;
  padding: 3.5px 6px;
  text-align: left;
  vertical-align: top;
}
th {
  background: #f1f5f9;
  color: #0f172a;
  font-weight: 700;
}
tbody tr:nth-child(even) {
  background: #f8fafc;
}
.grp-cell {
  font-weight: 700;
  color: #0f172a;
  white-space: nowrap;
}

/* Two-Column Grid on Page 2 */
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 5px;
}
`;

const LOCALES = {
  de: {
    outPdf: 'Open2C23T-Oscilloscope_Bedienungsanleitung.pdf',
    outPng: 'manual_preview_de.png',
    title: 'Open2C23T-Oscilloscope',
    subtitle: 'Bedienungsanleitung &amp; Tastenreferenz für Open2C23T / OpenScope Custom Firmware',
    badge: `Firmware ${VERSION}`,
    p1Shots: [
      { img: 'menu-1.png', cap: '1. Hauptmenü (2×2 Raster)' },
      { img: 'dmm-02-dc-voltage.png', cap: '2. Multimeter (MIN / AVG / MAX)' },
      { img: 'scope-1.png', cap: '3. Oszilloskop (Dual-Kanal)' },
      { img: 'gen-1.png', cap: '4. Signalgenerator' },
    ],
    sec1Title: '1. Tastenlayout &amp; globale Direkt-Shortcuts',
    btnBoxes: [
      { title: 'MENU &amp; ▶‖ OK', sub: 'Hauptmenü / Ausführen, HOLD (DMM), Run/Stop (Scope), Output (Gen)' },
      { title: 'CH1 &amp; CH2', sub: 'Kanal-Menüs, CH1 lang: Math/FFT/Bode bzw. Sweep/FM, CH1 (DMM): Stats-Reset' },
      { title: 'MOVE · CURSOR · TRIGGER · PRM', sub: '4 Kontext-Tasten unter dem Display; lang gedrückt: direkter Moduswechsel' },
      { title: 'AUTO, SAVE, ◀▶▲▼', sub: 'Auto-Setup / Nullabgleich, REL Δ / Afterglow / Screenshot, Navigation' },
    ],
    globalHtml: `<strong>Globale Langdruck-Shortcuts (jederzeit):</strong>
      ${keyBadge('MOVE', 'key-amber')} lang → <strong>Multimeter</strong> &nbsp;|&nbsp;
      ${keyBadge('CURSOR', 'key-amber')} lang → <strong>Oszilloskop</strong> &nbsp;|&nbsp;
      ${keyBadge('TRIGGER', 'key-amber')} lang → <strong>Generator</strong> &nbsp;|&nbsp;
      ${keyBadge('PRM', 'key-amber')} lang → <strong>Einstellungen</strong> &nbsp;|&nbsp;
      ${keyBadge('SAVE', 'key-violet')} lang → Screenshot (<code>IMG_NN.BMP</code> auf USB)`,
    sec2Title: '2. Multimeter (DMM) &amp; Oszilloskop — Tastenbelegung',
    dmmScopeHeaders: ['Modus', 'Taste / Aktion', 'Funktion'],
    dmmScopeRows: [
      ['Multimeter', `${keyBadge('MOVE', 'key-amber')} / ${keyBadge('CURSOR', 'key-amber')} / ${keyBadge('TRIGGER', 'key-amber')} / ${keyBadge('PRM', 'key-amber')} kurz`, 'Wechselt in der Gruppe: <strong>MOVE</strong> (V/Ω) Spannung · <strong>CURSOR</strong> Ω/Durchgang/Diode/Cap · <strong>TRIGGER</strong> (°C°F/LIVE) · <strong>PRM</strong> (A/mA) Strom.'],
      ['Multimeter', `${keyBadge('AUTO', 'key-amber')} kurz`, 'Schaltet zurück in den Modus <strong>AUTO Detect</strong> (erkennt DC/AC V, Ω, Kapazität, Strom, °C).'],
      ['Multimeter', `${keyBadge('▶‖ OK', 'key-blue')} kurz`, 'Schaltet <strong>HOLD</strong> ein/aus (friert Messwert und Statistik ein; bidirektionaler Sync mit Studio).'],
      ['Multimeter', `${keyBadge('SAVE', 'key-violet')} kurz`, 'Schaltet <strong>REL Δ</strong> ein/aus (Relativmessung mit zentrierter Balkenskala; Sync mit Studio).'],
      ['Multimeter', `${keyBadge('CH1', 'key-green')} kurz`, 'Setzt <strong>MIN / AVG / MAX</strong> sofort zurück und startet die Statistik neu (bei aktivem HOLD auf <code>--</code>).'],
      ['Oszilloskop', `${keyBadge('CH1', 'key-green')} / ${keyBadge('CH2', 'key-green')} kurz`, 'Öffnet das Kanalmenü (Ein/Aus, Tastkopf 1X/10X, Kopplung DC/AC, V/div) und wechselt den aktiven Kanal.'],
      ['Oszilloskop', `${keyBadge('CH1', 'key-green')} lang`, '<strong>Analytical / Math:</strong> Mathe, XY, <strong>adaptives FFT</strong>, <strong>4096-Sample Einkanal / Peak Detect</strong> (&lt;HW4) &amp; <strong>Bode-Plot</strong>.'],
      ['Oszilloskop', `${keyBadge('▶‖ OK', 'key-blue')} kurz`, 'Wechselt zwischen <strong>RUN</strong> und <strong>HOLD</strong>, ohne Trigger- oder Cursor-Einstellungen zu verändern.'],
      ['Oszilloskop', `${keyBadge('AUTO', 'key-amber')} kurz / lang`, '<strong>Kurz:</strong> Auto-Setup (bzw. Trigger auf 50 % im Trigger-Menü). <strong>Lang:</strong> Baseline-Nullabgleich (Tastspitzen an Masse legen!).'],
      ['Oszilloskop', `${keyBadge('MOVE', 'key-amber')} – ${keyBadge('PRM', 'key-amber')} kurz`, '<strong>MOVE:</strong> X/Y · <strong>CURSOR:</strong> Cursor · <strong>TRIGGER:</strong> Trigger (<code>AUTO</code>/<code>NORM</code>/<code>SINGLE</code>/<code>FREE</code>) · <strong>PRM:</strong> Bis zu 8 Messwerte &amp; Cursor-Bereich.'],
      ['Oszilloskop', `${keyBadge('SAVE', 'key-violet')} kurz · ${keyBadge('◀▶▲▼', 'key-gray')}`, '<strong>SAVE:</strong> Nachleuchten ein/aus. <strong>◀▶:</strong> Zeitbasis (Live) bzw. <strong>Zoom in HOLD/SINGLE</strong> (▶‖ setzt Original-Zeitbasis). <strong>▲▼:</strong> Direktes <strong>V/div</strong> am aktiven Kanal bzw. Move/Trigger-Pegel im Menü.'],
    ],
    p2Shots: [
      { img: 'dmm-07-ac-high-voltage.png', cap: 'Hochspannung (&gt; 30 V AC)' },
      { img: 'scope-fft.png', cap: 'FFT-Spektrum (CH1 / CH2)' },
      { img: 'scope-bode.png', cap: 'Bode-Diagramm (Sweep)' },
      { img: 'settings-1.png', cap: 'Einstellungen &amp; Systeminfo' },
    ],
    sec3Title: '3. Signalgenerator &amp; Einstellungsmenü',
    genHeaders: ['Signalgenerator', 'Taste / Aktion', 'Beschreibung'],
    genRows: [
      ['Ausgang', `${keyBadge('▶‖ OK', 'key-blue')} kurz`, 'Schaltet den Signalgenerator-Ausgang ein oder aus (grüne Output-Karte).'],
      ['Parameter', `${keyBadge('MOVE', 'key-amber')} – ${keyBadge('PRM', 'key-amber')} · ${keyBadge('◀▶▲▼', 'key-gray')}`, '<strong>MOVE:</strong> Wellenform (16 Formen inkl. <code>ARBITRARY</code> CSV) · <strong>CURSOR:</strong> 7-stellige Frequenz (<code>1 Hz</code>–<code>2,000,000 Hz</code>) · <strong>TRIGGER:</strong> Duty-Cycle · <strong>PRM:</strong> Amplitude (bleibt gespeichert).'],
      ['Sweep / FM', `${keyBadge('CH1', 'key-green')} lang`, 'Öffnet das Menü <strong>Sweep &amp; Modulation</strong> (linearer/logarithmischer Sweep sowie Sinus-/Dreieck-/Rechteck-FM).'],
      ['Arbitrary CSV', 'USB-Stammverzeichnis', 'CSV-Dateien (1–2048 Werte <code>0..255</code>, Dateiname ≤ 8 Zeichen + <code>.csv</code>, max. 8 Dateien) ins USB-Root kopieren und <code>ARBITRARY</code> wählen.'],
    ],
    setHeaders: ['Einstellung', 'Wertebereich', 'Beschreibung'],
    setRows: [
      ['Beep Volume', 'OFF / Stufen', 'Lautstärke für Tastentöne und Durchgangspieper (Hardware-Buzzer).'],
      ['Brightness', 'Helligkeitsstufen', 'Hintergrundbeleuchtung des LCD-Displays anpassen.'],
      ['Startup Screen', 'Menü / DMM / Scope / Gen', 'Startbildschirm direkt nach dem Einschalten festlegen.'],
      ['Auto Sleep', 'OFF / Zeitintervall', 'Automatisches Abschalten bei längerer Inaktivität.'],
      ['Bootloader Export', '<code>boot_*.bin</code> + <code>.txt</code>', 'Schreibgeschütztes Backup des Bootloaders inkl. CRC32 ins USB-Root (vor Bestätigung USB sicher auswerfen!).'],
      ['Factory Reset &amp; Info', 'Bestätigungsdialog', 'Ausfallsicheres Speichern (Fallback auf letzte gültige Settings/Kalibrierung), Reset sowie Firmware-/HW-/USB-Info.'],
    ],
    sec4Title: '4. Sicherheitshinweise, Hardware-Revisionen &amp; Firmware-Update',
    safetyTitle: 'Sicherheit &amp; Multimeter-Hinweise:',
    safetyItems: [
      '<strong>Hochspannung:</strong> Über <code>60 V DC</code> bzw. <code>30 V AC</code> erscheint rot <code>HIGH VOLTAGE</code>; bei <code>30–60 V DC</code> gelb <code>CAUTION</code>.',
      '<strong>Durchgang:</strong> Im Dioden-/Durchgangsmodus färbt sich der Wert unter <code>50 Ω</code> grün (<code>CLOSED</code>) mit Signalton.',
      '<strong>Strombuchsen:</strong> Hinweis <code>USE HI JACK</code> (A) bzw. <code>USE LO JACK</code> (mA/µA) beachten!',
      '<strong>LIVE-Phase:</strong> Einpolige Phasenprüfung — zur Sicherheit immer zweipolig mit Spannungsmessung prüfen.',
    ],
    cdcTitle: 'USB-CDC &amp; Companion Studio:',
    cdcItems: [
      'Live-Telemetrie (Scope, DMM <code>HOLD</code>/<code>REL</code>, Bode, Gen) für <strong>Open2C23T-Oscilloscope</strong> (Win, Linux, macOS, Android).',
      'Wichtige USB-Befehle: <code>VER?</code>, <code>DMM:?</code>, <code>GEN:SWEEP</code>/<code>GEN:FM</code>, <code>BODE:START</code>, <code>SHOT</code>.',
    ],
    hwTitle: 'Hardware-Revisionen (WICHTIG!):',
    hwItems: [
      '<strong>&lt; HW4.0</strong> (Startadresse <code>0x08008000</code>): Für Geräte, die ab Werk <strong>nicht</strong> mit Firmware <code>2.1.0</code> ausgeliefert wurden.',
      '<strong>HW4.0</strong> (Startadresse <code>0x08007000</code>): Für Geräte mit Werksversion <code>2.1.0</code> (neuerer FPGA-Transport).',
    ],
    bootTitle: 'Bootloader-Backup (Settings):',
    bootItems: [
      'Exportiert <code>boot_old.bin</code> (32 KiB) bzw. <code>boot_hw4.bin</code> (28 KiB) plus <code>.txt</code>-Prüfsumme ohne Flash-Schreibzugriff.',
    ],
    flashTitle: 'Firmware installieren &amp; In-App-Update:',
    flashHtml: `<ul>
      <li><strong>Erstinstallation (Bootloader):</strong> Gerät ausschalten → ${keyBadge('MENU', 'key-blue')} gedrückt halten + Power drücken → per USB-C-Datenkabel am PC anschließen (Laufwerk <code>FNIRSI IAP</code> erscheint) → passende <code>F2C23T-*.bin</code> ins Root kopieren → nach Abschluss neu starten.</li>
      <li><strong>In-App-Update (ab laufender Custom Firmware):</strong> Passende <code>F2C23T-*.bin</code> einfach auf das laufende USB-Laufwerk kopieren und ca. 30 s warten. Die Firmware sichert bei Bedarf <code>logo2c23.bmp</code>, prüft die Vektortabelle, flasht sicher und startet automatisch neu (Gerät währenddessen nicht ausschalten!).</li>
    </ul>`,
  },
  en: {
    outPdf: 'Open2C23T-Oscilloscope_User_Manual.pdf',
    outPng: 'manual_preview_en.png',
    title: 'Open2C23T-Oscilloscope',
    subtitle: 'User Manual &amp; Button Reference for Open2C23T / OpenScope Custom Firmware',
    badge: `Firmware ${VERSION}`,
    p1Shots: [
      { img: 'menu-1.png', cap: '1. Main Menu (2×2 Grid)' },
      { img: 'dmm-02-dc-voltage.png', cap: '2. Multimeter (MIN / AVG / MAX)' },
      { img: 'scope-1.png', cap: '3. Oscilloscope (Dual Channel)' },
      { img: 'gen-1.png', cap: '4. Signal Generator' },
    ],
    sec1Title: '1. Button Layout &amp; Global Shortcuts',
    btnBoxes: [
      { title: 'MENU &amp; ▶‖ OK', sub: 'Main menu / Confirm, HOLD (DMM), Run/Stop (Scope), Output (Gen)' },
      { title: 'CH1 &amp; CH2', sub: 'Channel menus, CH1 long: Math/FFT/Bode or Sweep/FM, CH1 (DMM): Stats reset' },
      { title: 'MOVE · CURSOR · TRIGGER · PRM', sub: '4 context keys below the display; long-press jumps directly to any instrument' },
      { title: 'AUTO, SAVE, ◀▶▲▼', sub: 'Auto-Setup / Zero-Cal, REL Δ / Afterglow / Screenshot, Navigation' },
    ],
    globalHtml: `<strong>Global Long-Press Shortcuts (Anywhere):</strong>
      ${keyBadge('MOVE', 'key-amber')} long → <strong>Multimeter</strong> &nbsp;|&nbsp;
      ${keyBadge('CURSOR', 'key-amber')} long → <strong>Oscilloscope</strong> &nbsp;|&nbsp;
      ${keyBadge('TRIGGER', 'key-amber')} long → <strong>Generator</strong> &nbsp;|&nbsp;
      ${keyBadge('PRM', 'key-amber')} long → <strong>Settings</strong> &nbsp;|&nbsp;
      ${keyBadge('SAVE', 'key-violet')} long → Screenshot (<code>IMG_NN.BMP</code> on USB)`,
    sec2Title: '2. Multimeter (DMM) &amp; Oscilloscope — Button Controls',
    dmmScopeHeaders: ['Mode', 'Button / Action', 'Function'],
    dmmScopeRows: [
      ['Multimeter', `${keyBadge('MOVE', 'key-amber')} / ${keyBadge('CURSOR', 'key-amber')} / ${keyBadge('TRIGGER', 'key-amber')} / ${keyBadge('PRM', 'key-amber')} short`, 'Cycles within each group: <strong>MOVE</strong> (V/Ω) Voltage · <strong>CURSOR</strong> Ω/Cont/Diode/Cap · <strong>TRIGGER</strong> (°C°F/LIVE) · <strong>PRM</strong> (A/mA) Current.'],
      ['Multimeter', `${keyBadge('AUTO', 'key-amber')} short`, 'Switches back to <strong>AUTO Detect</strong> mode (auto-detects DC/AC V, Ω, Cap, Current, °C).'],
      ['Multimeter', `${keyBadge('▶‖ OK', 'key-blue')} short`, 'Toggles <strong>HOLD</strong> (freezes reading &amp; statistics; bidirectional sync with Studio).'],
      ['Multimeter', `${keyBadge('SAVE', 'key-violet')} short`, 'Toggles <strong>REL Δ</strong> (relative measurement with zero-centered bar graph; syncs with Studio).'],
      ['Multimeter', `${keyBadge('CH1', 'key-green')} short`, 'Resets <strong>MIN / AVG / MAX</strong> immediately and restarts statistics (keeps <code>--</code> while HOLD is active).'],
      ['Oscilloscope', `${keyBadge('CH1', 'key-green')} / ${keyBadge('CH2', 'key-green')} short`, 'Opens the channel menu (Enable, Probe 1X/10X, Coupling DC/AC, V/div) and switches active channel.'],
      ['Oscilloscope', `${keyBadge('CH1', 'key-green')} long`, '<strong>Analytical / Math:</strong> Channel Math, XY, <strong>adaptive FFT</strong>, <strong>4096-pt 1-ch / Peak Detect</strong> (&lt;HW4) &amp; <strong>Bode Plot</strong>.'],
      ['Oscilloscope', `${keyBadge('▶‖ OK', 'key-blue')} short`, 'Toggles <strong>RUN / HOLD</strong> without changing selected trigger or cursor settings.'],
      ['Oscilloscope', `${keyBadge('AUTO', 'key-amber')} short / long`, '<strong>Short:</strong> Auto-Setup (or 50 % trigger level in Trigger menu). <strong>Long:</strong> Baseline zero calibration (short probes to ground!).'],
      ['Oscilloscope', `${keyBadge('MOVE', 'key-amber')} – ${keyBadge('PRM', 'key-amber')} short`, '<strong>MOVE:</strong> X/Y · <strong>CURSOR:</strong> Cursors · <strong>TRIGGER:</strong> Trigger (<code>AUTO</code>/<code>NORM</code>/<code>SINGLE</code>/<code>FREE</code>) · <strong>PRM:</strong> Up to 8 stats &amp; between cursors.'],
      ['Oscilloscope', `${keyBadge('SAVE', 'key-violet')} short · ${keyBadge('◀▶▲▼', 'key-gray')}`, '<strong>SAVE:</strong> Toggles persistence. <strong>◀▶:</strong> Timebase (Live) or <strong>Zoom in HOLD/SINGLE</strong> (▶‖ resumes original timebase). <strong>▲▼:</strong> Direct <strong>V/div</strong> for active channel, or Move/Trigger level in menus.'],
    ],
    p2Shots: [
      { img: 'dmm-07-ac-high-voltage.png', cap: 'High Voltage Alert (&gt; 30 V AC)' },
      { img: 'scope-fft.png', cap: 'FFT Spectrum (CH1 / CH2)' },
      { img: 'scope-bode.png', cap: 'Bode Plot (Sweep)' },
      { img: 'settings-1.png', cap: 'Settings &amp; System Info' },
    ],
    sec3Title: '3. Signal Generator &amp; Settings Menu',
    genHeaders: ['Generator', 'Button / Action', 'Description'],
    genRows: [
      ['Output', `${keyBadge('▶‖ OK', 'key-blue')} short`, 'Toggles signal generator output ON or OFF (green Output card).'],
      ['Parameters', `${keyBadge('MOVE', 'key-amber')} – ${keyBadge('PRM', 'key-amber')} · ${keyBadge('◀▶▲▼', 'key-gray')}`, '<strong>MOVE:</strong> Waveform (16 types incl. <code>ARBITRARY</code> CSV) · <strong>CURSOR:</strong> 7-digit Freq (<code>1 Hz</code>–<code>2,000,000 Hz</code>) · <strong>TRIGGER:</strong> Duty Cycle · <strong>PRM:</strong> Amplitude (saved across restarts).'],
      ['Sweep / FM', `${keyBadge('CH1', 'key-green')} long`, 'Opens <strong>Sweep &amp; Modulation</strong> menu (linear/logarithmic sweep and sine/triangle/square FM).'],
      ['Arbitrary CSV', 'USB root folder', 'Copy CSV files (1–2048 integer samples <code>0..255</code>, filename ≤ 8 chars + <code>.csv</code>, max 8 files) to USB root and pick <code>ARBITRARY</code>.'],
    ],
    setHeaders: ['Setting', 'Values / Range', 'Description'],
    setRows: [
      ['Beep Volume', 'OFF / Steps', 'Volume for key clicks and continuity buzzer.'],
      ['Brightness', 'Backlight levels', 'Adjusts LCD display backlight brightness.'],
      ['Startup Screen', 'Menu / DMM / Scope / Gen', 'Selects which tool opens automatically on power-up.'],
      ['Auto Sleep', 'OFF / Timeout', 'Automatic power-saving sleep after idle period.'],
      ['Bootloader Export', '<code>boot_*.bin</code> + <code>.txt</code>', 'Read-only bootloader backup with CRC32 to USB root (safely eject USB before confirming!).'],
      ['Factory Reset &amp; Info', 'Confirm dialog', 'Fail-safe flash writes (fallback to last verified settings/cal), factory reset, firmware/HW/USB info.'],
    ],
    sec4Title: '4. Safety Protections, Hardware Revisions &amp; Firmware Flashing',
    safetyTitle: 'Safety &amp; Multimeter Warnings:',
    safetyItems: [
      '<strong>High Voltage:</strong> Readings above <code>60 V DC</code> / <code>30 V AC</code> turn red (<code>HIGH VOLTAGE</code>); <code>30–60 V DC</code> shows amber <code>CAUTION</code>.',
      '<strong>Continuity:</strong> In Diode/Continuity mode, resistance below <code>50 Ω</code> turns green (<code>CLOSED</code>) with buzzer.',
      '<strong>Current Jacks:</strong> Always check <code>USE HI JACK</code> (A) vs. <code>USE LO JACK</code> (mA/µA)!',
      '<strong>LIVE Wire:</strong> Single-probe phase check only — always verify with a two-probe voltage measurement.',
    ],
    cdcTitle: 'USB-CDC &amp; Studio Companion:',
    cdcItems: [
      'Live telemetry (Scope, DMM <code>HOLD</code>/<code>REL</code>, Bode, Gen) for <strong>Open2C23T-Oscilloscope</strong> (Win, Linux, macOS, Android).',
      'Key USB commands: <code>VER?</code>, <code>DMM:?</code>, <code>GEN:SWEEP</code>/<code>GEN:FM</code>, <code>BODE:START</code>, <code>SHOT</code>.',
    ],
    hwTitle: 'Hardware Revisions (IMPORTANT!):',
    hwItems: [
      '<strong>&lt; HW4.0</strong> (app base <code>0x08008000</code>): For units that did <strong>not</strong> ship with stock firmware <code>2.1.0</code>.',
      '<strong>HW4.0</strong> (app base <code>0x08007000</code>): For units with stock firmware <code>2.1.0</code> (newer FPGA transport).',
    ],
    bootTitle: 'Bootloader Backup (Settings):',
    bootItems: [
      'Exports <code>boot_old.bin</code> (32 KiB) or <code>boot_hw4.bin</code> (28 KiB) plus <code>.txt</code> CRC32 without writing internal flash.',
    ],
    flashTitle: 'Flashing Firmware &amp; In-App Updates:',
    flashHtml: `<ul>
      <li><strong>First Install (Bootloader):</strong> Power off → hold ${keyBadge('MENU', 'key-blue')} + press Power → connect to PC via USB-C data cable (<code>FNIRSI IAP</code> drive appears) → copy matching <code>F2C23T-*.bin</code> to root → restart when done.</li>
      <li><strong>In-App Update (on running Custom Firmware):</strong> Copy matching <code>F2C23T-*.bin</code> onto the running firmware’s USB drive and wait ~30 s. It backs up <code>logo2c23.bmp</code> if needed, verifies vectors, flashes safely, and reboots automatically (do not power off while flashing!).</li>
    </ul>`,
  },
};

function renderTable(headers, rows, firstColClass = 'grp-cell') {
  const ths = headers.map((h) => `<th>${h}</th>`).join('');
  const trs = rows
    .map(
      (r) =>
        `<tr><td class="${firstColClass}">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`
    )
    .join('\n');
  return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

function buildHtml(lang) {
  const L = LOCALES[lang];
  const p1ShotsHtml = L.p1Shots
    .map(
      (s) => `<div class="shot-card"><img src="${imgDataUri(s.img)}" alt=""/><div class="shot-cap">${s.cap}</div></div>`
    )
    .join('\n');
  const p2ShotsHtml = L.p2Shots
    .map(
      (s) => `<div class="shot-card"><img src="${imgDataUri(s.img)}" alt=""/><div class="shot-cap">${s.cap}</div></div>`
    )
    .join('\n');
  const btnBoxesHtml = L.btnBoxes
    .map(
      (b) => `<div class="btn-box"><div class="btn-box-title">${b.title}</div><div class="btn-box-sub">${b.sub}</div></div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<title>${L.title}</title>
<style>${CSS}</style>
</head>
<body>
  <div class="page">
    <div class="banner">
      <div>
        <div class="banner-title">${L.title}</div>
        <div class="banner-sub">${L.subtitle}</div>
      </div>
      <div class="banner-badge">${L.badge}</div>
    </div>

    <div class="shots">${p1ShotsHtml}</div>

    <h2>${L.sec1Title}</h2>
    <div class="btn-grid">${btnBoxesHtml}</div>
    <div class="callout callout-blue">${L.globalHtml}</div>

    <h2>${L.sec2Title}</h2>
    ${renderTable(L.dmmScopeHeaders, L.dmmScopeRows)}
  </div>

  <div class="page page-break">
    <div class="shots">${p2ShotsHtml}</div>

    <h2>${L.sec3Title}</h2>
    ${renderTable(L.genHeaders, L.genRows)}
    ${renderTable(L.setHeaders, L.setRows)}

    <h2>${L.sec4Title}</h2>
    <div class="two-col">
      <div>
        <div class="callout callout-red">
          <div class="callout-title">${L.safetyTitle}</div>
          <ul>${L.safetyItems.map((i) => `<li>${i}</li>`).join('')}</ul>
        </div>
        <div class="callout callout-slate">
          <div class="callout-title">${L.cdcTitle}</div>
          <ul>${L.cdcItems.map((i) => `<li>${i}</li>`).join('')}</ul>
        </div>
      </div>
      <div>
        <div class="callout callout-slate">
          <div class="callout-title">${L.hwTitle}</div>
          <ul>${L.hwItems.map((i) => `<li>${i}</li>`).join('')}</ul>
        </div>
        <div class="callout callout-slate">
          <div class="callout-title">${L.bootTitle}</div>
          <ul>${L.bootItems.map((i) => `<li>${i}</li>`).join('')}</ul>
        </div>
      </div>
    </div>

    <div class="callout callout-blue">
      <div class="callout-title">${L.flashTitle}</div>
      ${L.flashHtml}
    </div>
  </div>
</body>
</html>`;
}

function main() {
  const browser = findBrowser();
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  for (const lang of ['de', 'en']) {
    const L = LOCALES[lang];
    const tmpHtml = path.join(DOCS_DIR, `_manual_${lang}.html`);
    const outPdf = path.join(DOCS_DIR, L.outPdf);
    const outPng = path.join(IMAGES_DIR, L.outPng);
    const htmlUrl = 'file:///' + tmpHtml.replace(/\\/g, '/');

    fs.writeFileSync(tmpHtml, buildHtml(lang), 'utf8');
    try {
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--no-pdf-header-footer',
          `--print-to-pdf=${outPdf}`,
          htmlUrl,
        ],
        { stdio: 'pipe' }
      );
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--window-size=992,1403',
          `--screenshot=${outPng}`,
          htmlUrl,
        ],
        { stdio: 'pipe' }
      );
    } finally {
      if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
    }
    console.log(`Generated ${outPdf} (${fs.statSync(outPdf).size} bytes)`);
    console.log(`Generated ${outPng} (${fs.statSync(outPng).size} bytes)`);
  }
}

main();
