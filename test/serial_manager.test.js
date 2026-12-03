const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const serialManager = require('../src/serial_manager');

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
