// Pure helpers for DMM telemetry placeholder & recording filtering.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DmmTelemetry = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function isPlaceholderReading(rawVal, status) {
    return String(rawVal || '').trim() === '' && String(status || '').trim().toUpperCase() !== 'OK';
  }

  function shouldRecordReading(reading) {
    if (!reading || reading.placeholder) return false;
    if (
      reading.status === 'OVERLOAD' ||
      reading.status === 'OPEN' ||
      reading.status === 'HOLD' ||
      reading.formatted === '0.L' ||
      reading.formatted === '----'
    ) {
      return false;
    }
    return true;
  }

  return { isPlaceholderReading, shouldRecordReading };
});
