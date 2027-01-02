(function () {
  'use strict';

  const locales = window.I18nLocales || {};
  const translator = window.I18nCore.createTranslator(locales, 'de');

  let currentBg = 'transparent';
  let previewView = 'auto';
  let hudView = 'auto';
  let serverStatus = { running: false, host: '127.0.0.1', port: 47232, clients: 0, hudOpen: false, hudAlwaysOnTop: true };
  let latestSnapshot = null;

  const statusPill = document.getElementById('obsStatusPill');
  const portInput = document.getElementById('inpObsPort');
  const btnToggleServer = document.getElementById('btnToggleObsServer');
  const errorBox = document.getElementById('obsErrorBox');
  const previewContainer = document.getElementById('obsPreviewContainer');
  const chkHudTop = document.getElementById('chkHudTop');
  const btnToggleHud = document.getElementById('btnToggleHud');

  function t(key, vars) {
    return translator.t(key, vars);
  }

  function updateUrls() {
    const port = Number(portInput.value) || serverStatus.port || 47232;
    const suffix = currentBg === 'transparent' ? '' : `?bg=${currentBg}`;
    document.getElementById('urlAuto').value = `http://127.0.0.1:${port}/auto${suffix}`;
    document.getElementById('urlDmm').value = `http://127.0.0.1:${port}/dmm${suffix}`;
    document.getElementById('urlScope').value = `http://127.0.0.1:${port}/scope${suffix}`;
  }

  function renderPreview() {
    if (!window.ObsOverlayRenderer || !previewContainer) return;
    previewContainer.className = 'obs-preview-box' + (currentBg === 'chroma' ? ' bg-chroma' : currentBg === 'glass' ? ' bg-glass' : '');
    window.ObsOverlayRenderer.render(previewContainer, latestSnapshot || {}, {
      view: previewView,
      bg: currentBg,
      compact: true
    });
  }

  function updateStatusUi(status) {
    if (!status) return;
    serverStatus = status;
    if (status.running) {
      statusPill.className = 'obs-pill live';
      statusPill.textContent = t('obs.status_live', { port: status.port, clients: status.clients || 0 });
      btnToggleServer.textContent = t('obs.stop_server');
      btnToggleServer.className = 'btn-action secondary';
      portInput.disabled = true;
    } else {
      statusPill.className = 'obs-pill';
      statusPill.textContent = t('obs.status_offline');
      btnToggleServer.textContent = t('obs.start_server');
      btnToggleServer.className = 'btn-action primary';
      portInput.disabled = false;
    }

    if (status.hudOpen) {
      btnToggleHud.textContent = t('obs.hud_close');
      btnToggleHud.className = 'btn-action secondary';
    } else {
      btnToggleHud.textContent = t('obs.hud_open');
      btnToggleHud.className = 'btn-action primary';
    }
    updateUrls();
  }

  function showError(msg) {
    if (!msg) {
      errorBox.hidden = true;
      errorBox.textContent = '';
      return;
    }
    errorBox.hidden = false;
    errorBox.textContent = msg;
  }

  document.getElementById('obsBgGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-bg]');
    if (!btn) return;
    currentBg = btn.dataset.bg;
    document.querySelectorAll('#obsBgGroup [data-bg]').forEach((b) => b.classList.toggle('active', b === btn));
    updateUrls();
    renderPreview();
  });

  document.getElementById('obsPreviewTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    previewView = btn.dataset.view;
    document.querySelectorAll('#obsPreviewTabs [data-view]').forEach((b) => b.classList.toggle('active', b === btn));
    renderPreview();
  });

  document.getElementById('obsHudViewGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hud-view]');
    if (!btn) return;
    hudView = btn.dataset.hudView;
    document.querySelectorAll('#obsHudViewGroup [data-hud-view]').forEach((b) => b.classList.toggle('active', b === btn));
  });

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.value);
        btn.textContent = t('obs.copied');
        setTimeout(() => {
          btn.textContent = t('obs.copy_url');
        }, 1200);
      } catch (_err) {}
    });
  });

  portInput.addEventListener('input', updateUrls);

  btnToggleServer.addEventListener('click', async () => {
    showError('');
    if (serverStatus.running) {
      const res = await window.api.stopObsServer();
      updateStatusUi(res);
    } else {
      const port = Number(portInput.value) || 47232;
      const res = await window.api.startObsServer(port);
      if (!res.ok && res.error) showError(res.error);
      updateStatusUi(res);
    }
  });

  btnToggleHud.addEventListener('click', async () => {
    if (serverStatus.hudOpen) {
      const res = await window.api.closeHudWindow();
      updateStatusUi(res);
    } else {
      const res = await window.api.openHudWindow({
        view: hudView,
        bg: currentBg === 'transparent' ? 'glass' : currentBg,
        alwaysOnTop: chkHudTop.checked
      });
      updateStatusUi(res);
    }
  });

  chkHudTop.addEventListener('change', async () => {
    await window.api.setHudAlwaysOnTop(chkHudTop.checked);
  });

  async function init() {
    const [snap, status] = await Promise.all([
      window.api.getObsSnapshot(),
      window.api.getObsStatus()
    ]);
    if (snap) {
      latestSnapshot = snap;
      if (snap.lang) translator.setLang(snap.lang);
    }
    window.I18nCore.applyTranslations(document, translator);
    if (status) {
      if (status.port) portInput.value = status.port;
      chkHudTop.checked = status.hudAlwaysOnTop !== false;
      updateStatusUi(status);
    } else {
      updateUrls();
    }
    renderPreview();
  }

  if (window.api && window.api.onObsStateUpdate) {
    window.api.onObsStateUpdate((snap) => {
      latestSnapshot = snap;
      renderPreview();
    });
  }

  setInterval(async () => {
    if (!window.api || !window.api.getObsStatus) return;
    const status = await window.api.getObsStatus();
    updateStatusUi(status);
  }, 1500);

  init();
}());
