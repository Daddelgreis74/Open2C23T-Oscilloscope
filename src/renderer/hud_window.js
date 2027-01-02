(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const BG_CYCLE = ['glass', 'transparent', 'chroma'];
  let currentView = params.get('view') || 'auto';
  let currentBg = params.get('bg') || 'glass';
  let alwaysOnTop = true;
  let latestSnapshot = {};

  const locales = window.I18nLocales || {};
  const translator = window.I18nCore.createTranslator(locales, 'de');
  const root = document.getElementById('hudRoot');
  const btnPin = document.getElementById('btnHudPin');
  const btnBg = document.getElementById('btnHudBg');

  function syncToolbar() {
    document.querySelectorAll('[data-hud-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hudView === currentView);
    });
    btnPin.classList.toggle('active', alwaysOnTop);
    btnBg.textContent = currentBg === 'chroma' ? 'Chroma' : currentBg === 'transparent' ? 'Transp.' : 'Glass';
  }

  function renderHud() {
    if (!window.ObsOverlayRenderer) return;
    window.ObsOverlayRenderer.render(root, latestSnapshot, {
      view: currentView,
      bg: currentBg,
      compact: true
    });
  }

  document.querySelectorAll('[data-hud-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentView = btn.dataset.hudView;
      syncToolbar();
      renderHud();
    });
  });

  btnBg.addEventListener('click', () => {
    const idx = BG_CYCLE.indexOf(currentBg);
    currentBg = BG_CYCLE[(idx + 1) % BG_CYCLE.length];
    syncToolbar();
    renderHud();
  });

  btnPin.addEventListener('click', async () => {
    alwaysOnTop = !alwaysOnTop;
    if (window.api && window.api.setHudAlwaysOnTop) {
      await window.api.setHudAlwaysOnTop(alwaysOnTop);
    }
    syncToolbar();
  });

  window.addEventListener('resize', renderHud);

  async function init() {
    if (window.api && window.api.getObsSnapshot) {
      const snap = await window.api.getObsSnapshot();
      if (snap) {
        latestSnapshot = snap;
        if (snap.lang) translator.setLang(snap.lang);
      }
    }
    window.I18nCore.applyTranslations(document, translator);
    syncToolbar();
    renderHud();
  }

  if (window.api && window.api.onObsStateUpdate) {
    window.api.onObsStateUpdate((snap) => {
      if (snap) latestSnapshot = snap;
      renderHud();
    });
  }

  init();
}());
