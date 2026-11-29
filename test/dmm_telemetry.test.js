const test = require('node:test');
const assert = require('node:assert');
const DmmTelemetry = require('../src/renderer/dmm_telemetry');

test('isPlaceholderReading detects empty non-OK telemetry frames (e.g. $DMM,<MODE>,,,HOLD)', () => {
  assert.strictEqual(DmmTelemetry.isPlaceholderReading('', 'HOLD'), true);
  assert.strictEqual(DmmTelemetry.isPlaceholderReading('   ', 'hold'), true);
  assert.strictEqual(DmmTelemetry.isPlaceholderReading('', 'OK'), false);
  assert.strictEqual(DmmTelemetry.isPlaceholderReading('0.000', 'HOLD'), false);
  assert.strictEqual(DmmTelemetry.isPlaceholderReading('12.34', 'OK'), false);
});

test('shouldRecordReading excludes placeholders, HOLD, OVERLOAD, OPEN, 0.L and ----', () => {
  assert.strictEqual(DmmTelemetry.shouldRecordReading(null), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OK', formatted: '12.34', placeholder: true }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'HOLD', formatted: '----' }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'HOLD', formatted: '0.000' }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OVERLOAD', formatted: '0.L' }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OPEN', formatted: 'OPEN' }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OK', formatted: '0.L' }), false);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OK', formatted: '----' }), false);

  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'OK', formatted: '12.34', placeholder: false }), true);
  assert.strictEqual(DmmTelemetry.shouldRecordReading({ status: 'ALERT', formatted: '3.300' }), true);
});
