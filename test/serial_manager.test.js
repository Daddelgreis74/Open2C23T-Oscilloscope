const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const serialManager = require('../src/serial_manager');
const { SerialManager } = serialManager;

test('setLogDirectory routes dmm_telemetry.log into the given directory', () => {
  const prevPath = serialManager.logFilePath;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'f2c23t-serial-log-'));
  try {
    serialManager.setLogDirectory(tmpDir);
    const expected = path.join(tmpDir, 'dmm_telemetry.log');
    assert.strictEqual(serialManager.logFilePath, expected);

    serialManager.logToFile('hello');
    const content = fs.readFileSync(expected, 'utf8');
    assert.ok(content.includes('hello'));
  } finally {
    serialManager.logFilePath = prevPath;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('setPreferredPort normalizes COM port overrides and defaults back to AUTO', () => {
  const prevPort = serialManager.preferredPort;
  try {
    assert.strictEqual(serialManager.setPreferredPort('com4'), 'COM4');
    assert.strictEqual(serialManager.preferredPort, 'COM4');
    assert.strictEqual(serialManager.setPreferredPort('/dev/ttyACM0'), '/dev/ttyACM0');
    assert.strictEqual(serialManager.preferredPort, '/dev/ttyACM0');
    assert.strictEqual(serialManager.setPreferredPort('invalid'), 'AUTO');
    assert.strictEqual(serialManager.preferredPort, 'AUTO');
    assert.strictEqual(serialManager.setPreferredPort('AUTO'), 'AUTO');
  } finally {
    serialManager.preferredPort = prevPort;
  }
});

test('logToFile rotates dmm_telemetry.log to .old once maxLogBytes is reached', () => {
  const prevPath = serialManager.logFilePath;
  const prevMax = serialManager.maxLogBytes;
  const prevCount = serialManager.logWriteCount;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'f2c23t-serial-rot-'));
  try {
    serialManager.maxLogBytes = 64;
    serialManager.setLogDirectory(tmpDir);
    const activeLog = path.join(tmpDir, 'dmm_telemetry.log');
    const oldLog = `${activeLog}.old`;

    serialManager.logToFile('first-line-exceeding-sixty-four-bytes-1234567890-abcdef');
    assert.strictEqual(fs.existsSync(oldLog), false);

    serialManager.logToFile('second-line-triggers-rotation');
    assert.strictEqual(fs.existsSync(oldLog), true);
    assert.ok(fs.readFileSync(oldLog, 'utf8').includes('first-line-exceeding'));
    assert.ok(fs.readFileSync(activeLog, 'utf8').includes('second-line-triggers-rotation'));
  } finally {
    serialManager.logFilePath = prevPath;
    serialManager.maxLogBytes = prevMax;
    serialManager.logWriteCount = prevCount;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('serial manager opens Linux devices, parses CRLF lines, and writes commands', async () => {
  class FakeSerialPort extends EventEmitter {
    static instances = [];

    constructor(options) {
      super();
      this.options = options;
      this.isOpen = false;
      this.writes = [];
      FakeSerialPort.instances.push(this);
    }

    open() {
      queueMicrotask(() => {
        this.isOpen = true;
        this.emit('open');
      });
    }

    set(_settings, callback) {
      callback(null);
    }

    write(data, callback) {
      this.writes.push(data);
      callback(null);
    }

    close(callback = () => {}) {
      this.isOpen = false;
      this.emit('close');
      callback(null);
    }
  }

  const manager = new SerialManager({ SerialPortClass: FakeSerialPort });
  const statuses = [];
  const lines = [];
  manager.emitLog = () => {};
  manager.onStatusCallback = (status) => statuses.push(status);
  manager.onLineCallback = (line) => lines.push(line);

  manager.spawnWorker('/dev/ttyACM0');
  await new Promise((resolve) => setImmediate(resolve));

  const connection = FakeSerialPort.instances[0];
  assert.equal(connection.options.path, '/dev/ttyACM0');
  assert.equal(connection.options.baudRate, 115200);
  assert.deepEqual(statuses.at(-1), { connected: true, port: '/dev/ttyACM0' });

  connection.emit('data', Buffer.from('$VER,2026.12.1,HW4.0\r'));
  connection.emit('data', Buffer.from('\n$DMM,DCV,3.3,V,OK\n'));
  assert.deepEqual(lines, ['$VER,2026.12.1,HW4.0', '$DMM,DCV,3.3,V,OK']);

  assert.deepEqual(manager.sendCommand('VER?'), { success: true });
  assert.deepEqual(connection.writes, ['VER?\n']);

  manager.killWorker();
  assert.deepEqual(statuses.at(-1), { connected: false, port: null });
});
