const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createObsServer } = require('../src/obs_server');

function httpRequest(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('OBS server serves /dmm, /scope, /auto with background options and rejects unknown/POST', async () => {
  const srv = createObsServer();
  const status = await srv.start(0);
  assert.strictEqual(status.running, true);
  assert.strictEqual(status.host, '127.0.0.1');
  assert.ok(status.port > 0);

  try {
    const dmm = await httpRequest(status.port, '/dmm?bg=transparent');
    assert.strictEqual(dmm.status, 200);
    assert.match(dmm.headers['content-type'], /text\/html/);
    assert.match(dmm.body, /ObsOverlayRenderer/);
    assert.match(dmm.body, /"view":"dmm"/);

    const scope = await httpRequest(status.port, '/scope?bg=chroma');
    assert.strictEqual(scope.status, 200);
    assert.match(scope.body, /"bg":"chroma"/);
    assert.match(scope.body, /#00ff00/);

    const auto = await httpRequest(status.port, '/auto?bg=glass');
    assert.strictEqual(auto.status, 200);
    assert.match(auto.body, /"bg":"glass"/);

    const notFound = await httpRequest(status.port, '/unknown');
    assert.strictEqual(notFound.status, 404);

    const post = await httpRequest(status.port, '/dmm', 'POST');
    assert.strictEqual(post.status, 405);
  } finally {
    await srv.stop();
  }
});

test('OBS server /status and /events SSE deliver initial state and live updates cleanly', async () => {
  const srv = createObsServer();
  const initial = await srv.start(0);

  try {
    srv.updateState({
      tab: 'dmm',
      connected: true,
      lang: 'de',
      dmm: { mode: 'DC V', subtype: 'DC', val: '12.34', unit: 'V', min: '12.30', max: '12.35', avg: '12.33', hold: false, rel: false, auto: true, trend: [12.3, 12.34] },
      scope: {},
      gen: {}
    });

    const statRes = await httpRequest(initial.port, '/status');
    assert.strictEqual(statRes.status, 200);
    const statJson = JSON.parse(statRes.body);
    assert.strictEqual(statJson.running, true);
    assert.strictEqual(statJson.state.dmm.val, '12.34');

    const events = [];
    await new Promise((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port: initial.port, path: '/events' }, (res) => {
        assert.strictEqual(res.statusCode, 200);
        assert.match(res.headers['content-type'], /text\/event-stream/);
        let buf = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          buf += chunk;
          const parts = buf.split('\n\n');
          buf = parts.pop();
          for (const frame of parts) {
            if (frame.startsWith('data: ')) {
              events.push(JSON.parse(frame.slice(6)));
            }
          }
          if (events.length === 1) {
            srv.updateState({
              tab: 'dmm',
              connected: true,
              lang: 'de',
              dmm: { mode: 'DC V', subtype: 'DC', val: '5.00', unit: 'V', min: '5.00', max: '5.00', avg: '5.00', hold: true, rel: false, auto: false, trend: [5.0] },
              scope: {},
              gen: {}
            });
          } else if (events.length >= 2) {
            req.destroy();
            resolve();
          }
        });
      });
      req.on('error', (err) => {
        if (events.length >= 2) resolve();
        else reject(err);
      });
    });

    assert.strictEqual(events[0].dmm.val, '12.34');
    assert.strictEqual(events[1].dmm.val, '5.00');
    assert.strictEqual(events[1].dmm.hold, true);
  } finally {
    const afterStop = await srv.stop();
    assert.strictEqual(afterStop.running, false);
    assert.strictEqual(afterStop.clients, 0);
  }
});
