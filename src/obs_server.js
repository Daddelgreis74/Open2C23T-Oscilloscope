const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const DEFAULT_PORT = 47232;
const HOST = '127.0.0.1';
const RENDERER_SCRIPT_PATH = path.join(__dirname, 'renderer', 'obs_overlay_renderer.js');

let cachedRendererScript = null;
function getRendererScript() {
  if (!cachedRendererScript) {
    cachedRendererScript = fs.readFileSync(RENDERER_SCRIPT_PATH, 'utf8');
  }
  return cachedRendererScript;
}

function normalizeView(raw) {
  if (raw === 'dmm' || raw === 'scope') return raw;
  return 'auto';
}

function normalizeBg(raw) {
  if (raw === 'glass' || raw === 'chroma') return raw;
  return 'transparent';
}

function parsePort(port) {
  if (port === 0) return 0;
  if (port === undefined || port === null || port === '') return DEFAULT_PORT;
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) {
    throw new RangeError(`Invalid OBS server port: ${port}`);
  }
  return n;
}

function createObsServer() {
  let server = null;
  let actualPort = null;
  let keepaliveTimer = null;
  const clients = new Set();
  let latestState = {
    tab: 'dmm',
    connected: false,
    lang: 'de',
    dmm: { mode: 'AUTO', subtype: 'DC', val: '--', unit: '', min: '--', max: '--', avg: '--', hold: false, rel: false, auto: true, trend: [] },
    scope: { tb: '--', v1: '1V', v2: '1V', running: false, wave1: null, wave2: null, offsetCh1: 0, offsetCh2: 0, ch1Freq: '--', ch1Vpp: '--', ch2Freq: '--', ch2Vpp: '--' },
    gen: { running: false, wave: 0, freq: 1000, amp: 33, duty: 50 }
  };

  function renderOverlayHtml(view, options = {}) {
    const safeView = normalizeView(view);
    const safeBg = normalizeBg(options.bg);
    const compact = Boolean(options.compact);
    const scriptContent = getRendererScript().replace(/<\/script>/gi, '<\\/script>');
    const initStateJson = JSON.stringify(latestState).replace(/</g, '\\u003c');
    const initOptsJson = JSON.stringify({ view: safeView, bg: safeBg, compact });

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Open2C23T OBS Overlay (${safeView.toUpperCase()})</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: ${safeBg === 'chroma' ? '#00ff00' : 'transparent'};
    }
    #obsRoot {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      padding: 8px;
    }
  </style>
</head>
<body>
  <div id="obsRoot"></div>
  <script>${scriptContent}</script>
  <script>
    (function () {
      var root = document.getElementById('obsRoot');
      var opts = ${initOptsJson};
      var currentState = ${initStateJson};
      window.ObsOverlayRenderer.render(root, currentState, opts);
      var es = new EventSource('/events');
      es.onmessage = function (ev) {
        try {
          currentState = JSON.parse(ev.data);
          window.ObsOverlayRenderer.render(root, currentState, opts);
        } catch (_e) {}
      };
    }());
  </script>
</body>
</html>`;
  }

  function handleRequest(req, res) {
    if (req.method !== 'GET') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const parsed = new URL(req.url || '/', `http://${HOST}`);
    const pathname = parsed.pathname;
    const bg = normalizeBg(parsed.searchParams.get('bg'));
    const compact = parsed.searchParams.get('compact') === '1';

    if (pathname === '/' || pathname === '/auto' || pathname === '/dmm' || pathname === '/scope') {
      const view = pathname === '/' ? 'auto' : pathname.slice(1);
      const html = renderOverlayHtml(view, { bg, compact });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(html);
      return;
    }

    if (pathname === '/status') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify(getStatus()));
      return;
    }

    if (pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      clients.add(res);
      try {
        res.write(`data: ${JSON.stringify(latestState)}\n\n`);
      } catch (_err) {
        clients.delete(res);
      }
      req.on('close', () => {
        clients.delete(res);
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }

  function start(port = DEFAULT_PORT) {
    const requestedPort = parsePort(port);
    if (server) {
      return Promise.resolve(getStatus());
    }

    return new Promise((resolve, reject) => {
      const srv = http.createServer(handleRequest);
      srv.on('error', (err) => {
        if (server === null) {
          reject(err);
        }
      });
      srv.listen(requestedPort, HOST, () => {
        server = srv;
        const addr = srv.address();
        actualPort = addr && typeof addr === 'object' ? addr.port : requestedPort;
        keepaliveTimer = setInterval(() => {
          for (const client of [...clients]) {
            try {
              client.write(': keepalive\n\n');
            } catch (_e) {
              clients.delete(client);
            }
          }
        }, 15_000);
        if (typeof keepaliveTimer.unref === 'function') {
          keepaliveTimer.unref();
        }
        resolve(getStatus());
      });
    });
  }

  function stop() {
    if (keepaliveTimer) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
    for (const client of [...clients]) {
      try {
        client.end();
        client.destroy();
      } catch (_e) {}
    }
    clients.clear();

    if (!server) {
      actualPort = null;
      return Promise.resolve(getStatus());
    }

    const srv = server;
    server = null;
    actualPort = null;
    return new Promise((resolve) => {
      srv.close(() => resolve(getStatus()));
    });
  }

  function updateState(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    latestState = snapshot;
    if (clients.size === 0) return;
    const payload = `data: ${JSON.stringify(latestState)}\n\n`;
    for (const client of [...clients]) {
      try {
        client.write(payload);
      } catch (_e) {
        clients.delete(client);
      }
    }
  }

  function getStatus() {
    return {
      running: Boolean(server),
      host: HOST,
      port: actualPort ?? DEFAULT_PORT,
      clients: clients.size,
      state: latestState
    };
  }

  return {
    start,
    stop,
    updateState,
    getStatus,
    renderOverlayHtml
  };
}

const defaultServer = createObsServer();

module.exports = {
  DEFAULT_PORT,
  HOST,
  createObsServer,
  start: (...args) => defaultServer.start(...args),
  stop: () => defaultServer.stop(),
  updateState: (snapshot) => defaultServer.updateState(snapshot),
  getStatus: () => defaultServer.getStatus(),
  renderOverlayHtml: (view, opts) => defaultServer.renderOverlayHtml(view, opts)
};
