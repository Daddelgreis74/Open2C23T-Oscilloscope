const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVerLine, parseUpdLine, parseBeepLine, parseDmmStateLine, parseGenModLine } = require('../src/renderer/cdc_meta');

test('parseVerLine extracts firmware version and hardware revision', () => {
  assert.deepEqual(parseVerLine('$VER,v2026.11.7,HW4.0'), {
    version: 'v2026.11.7',
    hw: 'HW4.0'
  });
  assert.deepEqual(parseVerLine('  $VER,v2026.11.7,<HW4.0\r\n'), {
    version: 'v2026.11.7',
    hw: '<HW4.0'
  });
});

test('parseVerLine rejects malformed or unrelated lines', () => {
  assert.equal(parseVerLine('$VER,v2026.11.7'), null);
  assert.equal(parseVerLine('$VER,,HW4.0'), null);
  assert.equal(parseVerLine('$DMM,DCV,0.000,V,OK'), null);
  assert.equal(parseVerLine(''), null);
});

test('parseUpdLine parses staging and error states cleanly', () => {
  assert.deepEqual(parseUpdLine('$UPD,1,0,131072,268302'), {
    state: 1,
    stateName: 'staging',
    error: 0,
    bytes: 131072,
    expected: 268302
  });
  assert.deepEqual(parseUpdLine('$UPD,3,2,196608,268302'), {
    state: 3,
    stateName: 'error',
    error: 2,
    bytes: 196608,
    expected: 268302
  });
});

test('parseUpdLine rejects invalid or non-update lines', () => {
  assert.equal(parseUpdLine('$UPD,1,0,100'), null);
  assert.equal(parseUpdLine('$UPD,-1,0,0,0'), null);
  assert.equal(parseUpdLine('$GEN,0,1000,0,33'), null);
});

test('parseBeepLine parses fast hardware continuity $BEEP events', () => {
  assert.deepEqual(parseBeepLine('$BEEP,1'), { active: true });
  assert.deepEqual(parseBeepLine('  $BEEP,0\r\n'), { active: false });
  assert.equal(parseBeepLine('$BEEP,2'), null);
  assert.equal(parseBeepLine('$DMM,CONT,0.1,OHM,OK'), null);
  assert.equal(parseBeepLine(''), null);
});

test('parseDmmStateLine parses hardware $DMMSTATE HOLD and REL telemetry', () => {
  assert.deepEqual(parseDmmStateLine('$DMMSTATE,1,0,'), { hold: true, rel: false, ref: 0 });
  assert.deepEqual(parseDmmStateLine('$DMMSTATE,0,1,5.070'), { hold: false, rel: true, ref: 5.07 });
  assert.deepEqual(parseDmmStateLine(' $DMMSTATE,1,1,-2.345\r\n'), { hold: true, rel: true, ref: -2.345 });
  assert.deepEqual(parseDmmStateLine('$DMMSTATE,0,0,'), { hold: false, rel: false, ref: 0 });
  assert.equal(parseDmmStateLine('$DMMSTATE,2,0,'), null);
  assert.equal(parseDmmStateLine('$DMMSTATE,1'), null);
  assert.equal(parseDmmStateLine('$DMM,AUTO,AUTO,,OK'), null);
});

test('parseGenModLine parses $GENMOD sweep and FM telemetry', () => {
  assert.deepEqual(parseGenModLine('$GENMOD,1,1500,100,20000,0,0,5\r\n'), {
    sweepMode: 1,
    sweepMs: 1500,
    startHz: 100,
    stopHz: 20000,
    fmMode: 0,
    fmWave: 0,
    fmHz: 5
  });
  assert.deepEqual(parseGenModLine('$GENMOD,0,1000,100,10000,1,2,8'), {
    sweepMode: 0,
    sweepMs: 1000,
    startHz: 100,
    stopHz: 10000,
    fmMode: 1,
    fmWave: 2,
    fmHz: 8
  });
  assert.equal(parseGenModLine('$GENMOD,3,1000,100,10000,0,0,5'), null);
  assert.equal(parseGenModLine('$GENMOD,1,1000,100,10000,0,0,11'), null);
  assert.equal(parseGenModLine('$GENMOD,1,1000,100'), null);
  assert.equal(parseGenModLine('$GEN,1,1000,0,33'), null);
});
