(function (global) {
  'use strict';

  const WAVE_NAMES = ['Sine', 'Square', 'Triangle', 'Full', 'Half', 'Noise', 'DC'];
  const COUNTS_PER_DIV = 20000 / 754;
  const SCOPE_X_DIVS = 12;
  const SCOPE_Y_DIVS = 8;

  function normalizeOptions(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const view = opts.view === 'dmm' || opts.view === 'scope' ? opts.view : 'auto';
    const bg = opts.bg === 'glass' || opts.bg === 'chroma' ? opts.bg : 'transparent';
    const compact = Boolean(opts.compact);
    return { view, bg, compact };
  }

  function applyBackground(container, bg) {
    const doc = container && container.ownerDocument;
    if (doc && doc.body) {
      doc.body.style.background = bg === 'chroma' ? '#00ff00' : 'transparent';
    }
    container.dataset.obsBg = bg;
  }

  function formatFreq(hz) {
    const n = Number(hz);
    if (!Number.isFinite(n) || n <= 0) return '0 Hz';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, '')} MHz`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(2).replace(/\.00$/, '')} kHz`;
    return `${Math.round(n)} Hz`;
  }

  function ensureStyles(doc) {
    if (!doc || doc.getElementById('obsOverlayStyles')) return;
    const style = doc.createElement('style');
    style.id = 'obsOverlayStyles';
    style.textContent = `
      .obs-card {
        box-sizing: border-box;
        width: 100%;
        height: 100%;
        min-height: 120px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 8px;
        padding: 12px 14px;
        border-radius: 14px;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        color: #f1f5f9;
        user-select: none;
        overflow: hidden;
      }
      .obs-card[data-bg="transparent"] {
        background: rgba(10, 14, 24, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.22);
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.75);
      }
      .obs-card[data-bg="glass"] {
        background: rgba(10, 14, 24, 0.88);
        border: 1px solid rgba(56, 189, 248, 0.28);
        box-shadow: 0 10px 30px rgba(2, 6, 23, 0.55);
      }
      .obs-card[data-bg="chroma"] {
        background: rgba(10, 14, 24, 0.94);
        border: 1px solid rgba(56, 189, 248, 0.42);
      }
      .obs-card.compact {
        padding: 8px 10px;
        gap: 6px;
      }
      .obs-card.compact .obs-badge {
        font-size: 10px;
        padding: 1px 6px;
      }
      .obs-card.compact .obs-canvas-wrap.scope {
        min-height: 110px;
      }
      .obs-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .obs-badges {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .obs-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        background: rgba(30, 41, 59, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.28);
        color: #cbd5e1;
      }
      .obs-badge.live { border-color: rgba(16, 185, 129, 0.5); color: #34d399; }
      .obs-badge.offline { border-color: rgba(100, 116, 139, 0.4); color: #94a3b8; }
      .obs-badge.hold { border-color: rgba(245, 158, 11, 0.55); color: #fbbf24; }
      .obs-badge.rel { border-color: rgba(34, 211, 238, 0.55); color: #22d3ee; }
      .obs-badge.ch1 { border-color: rgba(250, 204, 21, 0.5); color: #facc15; }
      .obs-badge.ch2 { border-color: rgba(0, 242, 254, 0.5); color: #00f2fe; }
      .obs-badge.gen-on { border-color: rgba(16, 185, 129, 0.55); color: #34d399; }
      .obs-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: currentColor;
      }
      .obs-dmm-main {
        display: flex;
        align-items: baseline;
        justify-content: flex-end;
        gap: 10px;
        padding: 4px 2px;
      }
      .obs-dmm-value {
        font-family: 'Cascadia Mono', 'Consolas', monospace;
        font-variant-numeric: tabular-nums;
        font-size: clamp(28px, 6vw, 48px);
        font-weight: 800;
        line-height: 1.05;
        color: #38bdf8;
        letter-spacing: -0.02em;
      }
      .obs-dmm-unit {
        font-size: clamp(16px, 2.8vw, 24px);
        font-weight: 700;
        color: #94a3b8;
      }
      .obs-dmm-stats {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        font-family: 'Cascadia Mono', 'Consolas', monospace;
        font-variant-numeric: tabular-nums;
        font-size: 12px;
        color: #cbd5e1;
        background: rgba(15, 23, 42, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.14);
        border-radius: 8px;
        padding: 5px 10px;
      }
      .obs-stat-lbl {
        color: #64748b;
        font-size: 10px;
        margin-right: 4px;
      }
      .obs-canvas-wrap {
        position: relative;
        width: 100%;
        flex: 1 1 auto;
        min-height: 52px;
        border-radius: 8px;
        background: rgba(2, 6, 23, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.16);
        overflow: hidden;
      }
      .obs-canvas-wrap.scope {
        min-height: 120px;
      }
      .obs-canvas {
        display: block;
        width: 100%;
        height: 100%;
      }
      .obs-empty-msg {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        color: #64748b;
        pointer-events: none;
      }
      .obs-gen-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        background: rgba(15, 23, 42, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.14);
        border-radius: 8px;
        padding: 8px 10px;
      }
      .obs-gen-cell-lbl {
        font-size: 10px;
        color: #64748b;
        text-transform: uppercase;
      }
      .obs-gen-cell-val {
        font-family: 'Cascadia Mono', 'Consolas', monospace;
        font-size: 16px;
        font-weight: 700;
        color: #f8fafc;
      }
    `;
    doc.head.appendChild(style);
  }

  function ensureCard(container) {
    const doc = container.ownerDocument;
    ensureStyles(doc);
    let card = container._obsCard;
    if (!card || card.parentNode !== container) {
      container.innerHTML = '';
      card = doc.createElement('div');
      card.className = 'obs-card';

      const topRow = doc.createElement('div');
      topRow.className = 'obs-top-row';
      const badges = doc.createElement('div');
      badges.className = 'obs-badges';
      const metaRight = doc.createElement('div');
      metaRight.className = 'obs-badges';
      topRow.append(badges, metaRight);

      const middle = doc.createElement('div');
      const canvasWrap = doc.createElement('div');
      canvasWrap.className = 'obs-canvas-wrap';
      const canvas = doc.createElement('canvas');
      canvas.className = 'obs-canvas';
      const emptyMsg = doc.createElement('div');
      emptyMsg.className = 'obs-empty-msg';
      canvasWrap.append(canvas, emptyMsg);

      card.append(topRow, middle, canvasWrap);
      container.appendChild(card);
      container._obsCard = card;
      container._obsEls = { topRow, badges, metaRight, middle, canvasWrap, canvas, emptyMsg };
    }
    return { card, els: container._obsEls };
  }

  function badgeHtml(text, cls, withDot) {
    const dot = withDot ? '<span class="obs-dot"></span>' : '';
    return `<span class="obs-badge ${cls || ''}">${dot}${escapeHtml(text)}</span>`;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function syncCanvasSize(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const w = Math.max(120, Math.round((rect.width || 360) * dpr));
    const h = Math.max(52, Math.round((rect.height || 100) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  }

  function drawSparkline(canvas, trend) {
    const { w, h, dpr } = syncCanvasSize(canvas);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const pts = Array.isArray(trend) ? trend.map(Number).filter(Number.isFinite) : [];
    if (pts.length < 2) return false;

    let min = Math.min(...pts);
    let max = Math.max(...pts);
    if (max - min < 1e-9) {
      min -= 0.5;
      max += 0.5;
    }
    const padX = 6 * dpr;
    const padY = 6 * dpr;
    const spanX = w - padX * 2;
    const spanY = h - padY * 2;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(padX, h / 2);
    ctx.lineTo(w - padX, h / 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const x = padX + (i / (pts.length - 1)) * spanX;
      const y = padY + (1 - (pts[i] - min) / (max - min)) * spanY;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return true;
  }

  function drawScopeTraces(canvas, scope) {
    const { w, h, dpr } = syncCanvasSize(canvas);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    // 12x8 graticule
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < SCOPE_X_DIVS; i += 1) {
      const x = (i / SCOPE_X_DIVS) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < SCOPE_Y_DIVS; j += 1) {
      const y = (j / SCOPE_Y_DIVS) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const drawChannel = (wave, offsetDivs, color) => {
      if (!Array.isArray(wave) || wave.length < 2) return false;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * dpr;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const pxPerDiv = h / SCOPE_Y_DIVS;
      for (let i = 0; i < wave.length; i += 1) {
        const x = (i / (wave.length - 1)) * w;
        const divsFromCenter = (Number(wave[i]) - 128) / COUNTS_PER_DIV + (Number(offsetDivs) || 0);
        const y = (h / 2) - divsFromCenter * pxPerDiv;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      return true;
    };

    const has1 = drawChannel(scope.wave1, scope.offsetCh1, '#facc15');
    const has2 = drawChannel(scope.wave2, scope.offsetCh2, '#00f2fe');
    return has1 || has2;
  }

  function drawGenPreview(canvas, gen) {
    const { w, h, dpr } = syncCanvasSize(canvas);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const wave = Number(gen.wave) || 0;
    const duty = Math.max(1, Math.min(99, Number(gen.duty) || 50)) / 100;
    const padY = 10 * dpr;
    const ampPx = (h - padY * 2) * 0.45;
    const midY = h / 2;

    ctx.strokeStyle = gen.running ? '#34d399' : '#38bdf8';
    ctx.lineWidth = 2.2 * dpr;
    ctx.beginPath();
    const steps = 160;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * 2; // 2 cycles
      const ph = t - Math.floor(t);
      let yNorm = 0;
      if (wave === 0) yNorm = Math.sin(ph * Math.PI * 2);
      else if (wave === 1) yNorm = ph < duty ? 1 : -1;
      else if (wave === 2) yNorm = ph < 0.5 ? (ph * 4 - 1) : (3 - ph * 4);
      else if (wave === 3) yNorm = Math.abs(Math.sin(ph * Math.PI * 2)) * 2 - 1;
      else if (wave === 4) { const s = Math.sin(ph * Math.PI * 2); yNorm = s > 0 ? s : 0; }
      else if (wave === 5) yNorm = Math.sin(i * 12.9898) * 0.7;
      else yNorm = 0.6;

      const x = (i / steps) * w;
      const y = midY - yNorm * ampPx;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function render(container, rawState, rawOptions) {
    if (!container) return;
    const opts = normalizeOptions(rawOptions);
    const state = rawState && typeof rawState === 'object' ? rawState : {};
    applyBackground(container, opts.bg);

    const { card, els } = ensureCard(container);
    card.dataset.bg = opts.bg;
    card.classList.toggle('compact', opts.compact);

    let activeView = opts.view;
    if (activeView === 'auto') {
      if (state.tab === 'scope') activeView = 'scope';
      else if (state.tab === 'generator') activeView = 'generator';
      else activeView = 'dmm';
    }

    const connected = Boolean(state.connected);
    const lang = state.lang || 'de';
    const waitText = lang === 'en' ? 'Waiting for signal…' : 'Warte auf Signal…';

    if (activeView === 'scope') {
      const sc = state.scope || {};
      els.badges.innerHTML = [
        badgeHtml(sc.running ? 'RUN' : 'STOP', sc.running ? 'live' : 'hold', true),
        badgeHtml(`CH1 ${sc.v1 || '1V'} • ${sc.ch1Freq || '--'} • ${sc.ch1Vpp || '--'}`, 'ch1', false),
        badgeHtml(`CH2 ${sc.v2 || '1V'} • ${sc.ch2Freq || '--'} • ${sc.ch2Vpp || '--'}`, 'ch2', false)
      ].join('');
      els.metaRight.innerHTML = badgeHtml(sc.tb || '--', '', false);
      els.middle.innerHTML = '';
      els.canvasWrap.className = 'obs-canvas-wrap scope';
      const hasWaves = drawScopeTraces(els.canvas, sc);
      els.emptyMsg.textContent = hasWaves ? '' : waitText;
      return;
    }

    if (activeView === 'generator') {
      const gen = state.gen || {};
      const waveName = WAVE_NAMES[Number(gen.wave) || 0] || 'Sine';
      els.badges.innerHTML = [
        badgeHtml(gen.running ? 'GEN ON' : 'GEN OFF', gen.running ? 'gen-on' : 'offline', true),
        badgeHtml(waveName.toUpperCase(), '', false)
      ].join('');
      els.metaRight.innerHTML = badgeHtml('DDS', '', false);
      els.middle.innerHTML = `
        <div class="obs-gen-grid">
          <div><div class="obs-gen-cell-lbl">FREQ</div><div class="obs-gen-cell-val">${escapeHtml(formatFreq(gen.freq || 1000))}</div></div>
          <div><div class="obs-gen-cell-lbl">AMP</div><div class="obs-gen-cell-val">${((Number(gen.amp) || 33) / 10).toFixed(1)} V</div></div>
          <div><div class="obs-gen-cell-lbl">DUTY</div><div class="obs-gen-cell-val">${Number(gen.duty) || 50}%</div></div>
        </div>`;
      els.canvasWrap.className = 'obs-canvas-wrap';
      drawGenPreview(els.canvas, gen);
      els.emptyMsg.textContent = '';
      return;
    }

    // DMM View
    const dmm = state.dmm || {};
    const badges = [
      badgeHtml(connected ? 'LIVE' : 'OFFLINE', connected ? 'live' : 'offline', true),
      badgeHtml(dmm.mode || 'AUTO', '', false)
    ];
    if (dmm.subtype) badges.push(badgeHtml(dmm.subtype, '', false));
    if (dmm.auto) badges.push(badgeHtml('AUTO', '', false));
    if (dmm.hold) badges.push(badgeHtml('HOLD', 'hold', false));
    if (dmm.rel) badges.push(badgeHtml('REL Δ', 'rel', false));
    els.badges.innerHTML = badges.join('');
    els.metaRight.innerHTML = '';

    const hideStats = opts.compact && (container.clientWidth > 0 && container.clientWidth < 340);
    els.middle.innerHTML = `
      <div class="obs-dmm-main">
        <span class="obs-dmm-value">${escapeHtml(dmm.val || '--')}</span>
        <span class="obs-dmm-unit">${escapeHtml(dmm.unit || '')}</span>
      </div>
      ${hideStats ? '' : `
      <div class="obs-dmm-stats">
        <div><span class="obs-stat-lbl">MIN</span>${escapeHtml(dmm.min || '--')}</div>
        <div><span class="obs-stat-lbl">MAX</span>${escapeHtml(dmm.max || '--')}</div>
        <div><span class="obs-stat-lbl">AVG</span>${escapeHtml(dmm.avg || '--')}</div>
      </div>`}`;

    els.canvasWrap.className = 'obs-canvas-wrap';
    const hasTrend = drawSparkline(els.canvas, dmm.trend);
    els.emptyMsg.textContent = hasTrend ? '' : '';
  }

  global.ObsOverlayRenderer = { render };
}(typeof window !== 'undefined' ? window : globalThis));
