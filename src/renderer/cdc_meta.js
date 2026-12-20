// Pure parsers for OpenScope USB-CDC identity ($VER) and update status ($UPD) frames.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CdcMeta = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const UPD_STATES = ['idle', 'staging', 'ready', 'error', 'applying'];

  function parseVerLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$VER,')) return null;
    const parts = trimmed.split(',');
    if (parts.length < 3) return null;
    const version = parts[1].trim();
    const hw = parts[2].trim();
    if (!version || !hw) return null;
    return { version, hw };
  }

  function parseUpdLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$UPD,')) return null;
    const parts = trimmed.split(',');
    if (parts.length < 5) return null;
    const state = parseInt(parts[1].trim(), 10);
    const error = parseInt(parts[2].trim(), 10);
    const bytes = parseInt(parts[3].trim(), 10);
    const expected = parseInt(parts[4].trim(), 10);
    if (![state, error, bytes, expected].every(Number.isFinite) || state < 0) return null;
    return {
      state,
      stateName: UPD_STATES[state] || 'unknown',
      error,
      bytes,
      expected
    };
  }

  function parseBeepLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (trimmed === '$BEEP,1') return { active: true };
    if (trimmed === '$BEEP,0') return { active: false };
    return null;
  }

  function parseDmmStateLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$DMMSTATE,')) return null;
    const parts = trimmed.split(',');
    if (parts.length < 3) return null;
    const holdRaw = parts[1].trim();
    const relRaw = parts[2].trim();
    if ((holdRaw !== '0' && holdRaw !== '1') || (relRaw !== '0' && relRaw !== '1')) return null;
    const rel = relRaw === '1';
    let ref = 0;
    if (rel && parts.length >= 4) {
      const parsed = parseFloat(parts[3].trim().replace(',', '.'));
      if (Number.isFinite(parsed)) ref = parsed;
    }
    return { hold: holdRaw === '1', rel, ref };
  }

  function parseGenModLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$GENMOD,')) return null;
    const parts = trimmed.split(',');
    if (parts.length < 8) return null;
    const nums = parts.slice(1, 8).map((p) => Number(p.trim()));
    if (nums.some((n) => !Number.isInteger(n))) return null;
    const [sweepMode, sweepMs, startHz, stopHz, fmMode, fmWave, fmHz] = nums;
    if (sweepMode < 0 || sweepMode > 2) return null;
    if (sweepMs < 1 || sweepMs > 9999) return null;
    if (startHz < 1 || startHz > 2000000) return null;
    if (stopHz < 1 || stopHz > 2000000) return null;
    if (fmMode < 0 || fmMode > 1) return null;
    if (fmWave < 0 || fmWave > 2) return null;
    if (fmHz < 1 || fmHz > 10) return null;
    return { sweepMode, sweepMs, startHz, stopHz, fmMode, fmWave, fmHz };
  }

  function parseBodeLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$BODE,')) return null;
    const parts = trimmed.split(',');
    const tag = parts[1] ? parts[1].trim().toUpperCase() : '';
    if (tag === 'DONE') return { type: 'done' };
    if (tag === 'START') {
      if (parts.length < 5) return null;
      const startHz = Number(parts[2].trim());
      const stopHz = Number(parts[3].trim());
      const steps = Number(parts[4].trim());
      if (![startHz, stopHz, steps].every(Number.isInteger)) return null;
      if (startHz < 1 || startHz > 2000000 || stopHz < 1 || stopHz > 2000000 || steps < 2 || steps > 128) return null;
      return { type: 'start', startHz, stopHz, steps };
    }
    if (parts.length < 6) return null;
    const step = Number(parts[1].trim());
    const total = Number(parts[2].trim());
    const freqHz = Number(parts[3].trim());
    const gainTenths = Number(parts[4].trim());
    const phaseTenths = Number(parts[5].trim());
    if (![step, total, freqHz, gainTenths, phaseTenths].every(Number.isInteger)) return null;
    if (step < 0 || total < 2 || step >= total || freqHz < 1) return null;
    return { type: 'point', step, total, freqHz, gainDb: gainTenths / 10, phaseDeg: phaseTenths / 10 };
  }

  function parseScopeStateLine(line) {
    if (!line || typeof line !== 'string') return null;
    const trimmed = line.trim();
    if (!trimmed.startsWith('$SCOPESTATE,')) return null;
    const parts = trimmed.split(',');
    if (parts.length < 13) return null;
    const nums = parts.slice(1, 13).map((p) => Number(p.trim()));
    if (nums.some((n) => !Number.isInteger(n))) return null;
    const [tb, vdiv1, vdiv2, coup1, coup2, en1, en2, trigMode, trigSrc, trigEdge, trigLevel, running] = nums;
    if (tb < 0 || vdiv1 < 0 || vdiv2 < 0) return null;
    if ((coup1 !== 0 && coup1 !== 1) || (coup2 !== 0 && coup2 !== 1)) return null;
    if ((en1 !== 0 && en1 !== 1) || (en2 !== 0 && en2 !== 1)) return null;
    if (trigMode < 0 || trigMode > 3) return null;
    if (trigSrc !== 1 && trigSrc !== 2) return null;
    if (trigEdge !== 0 && trigEdge !== 1) return null;
    if (trigLevel < 0 || trigLevel > 255) return null;
    if (running !== 0 && running !== 1) return null;
    return {
      tb,
      vdiv1,
      vdiv2,
      coup1: coup1 === 1,
      coup2: coup2 === 1,
      en1: en1 === 1,
      en2: en2 === 1,
      trigMode,
      trigSrc,
      trigEdge,
      trigLevel,
      running: running === 1
    };
  }

  return {
    parseVerLine,
    parseUpdLine,
    parseBeepLine,
    parseDmmStateLine,
    parseGenModLine,
    parseBodeLine,
    parseScopeStateLine,
    UPD_STATES
  };
});
