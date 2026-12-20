const https = require('https');
const fs = require('fs');
const path = require('path');
const fwFlasher = require('./fw_flasher');

const OPENSCOPE_RELEASES_API = 'https://api.github.com/repos/rosenrot00/OpenScope-2C23T/releases/latest';
const NEOSCOPE_RELEASES_API = 'https://api.github.com/repos/Daddelgreis74/Open2C23T-Oscilloscope/releases/latest';

const FIRMWARE_CHANNELS = {
  neoscope: NEOSCOPE_RELEASES_API,
  openscope: OPENSCOPE_RELEASES_API
};

function getReleaseApiUrl(channel) {
  return FIRMWARE_CHANNELS[channel] || NEOSCOPE_RELEASES_API;
}

function pickOpenScopeAsset(assets, targetHw) {
  const hw = fwFlasher.normalizeHwRev(targetHw);
  if (!hw || !Array.isArray(assets)) return null;

  const bins = assets.filter(
    (a) => a && typeof a.name === 'string' && /^f2c23t.*\.bin$/i.test(a.name) && typeof a.browser_download_url === 'string'
  );

  if (hw === 'HW4.0') {
    return bins.find((a) => /hw4\.?0|08007000/i.test(a.name)) || null;
  }
  return bins.find((a) => /08008000|lt-hw4/i.test(a.name) && !/hw4/i.test(a.name)) || null;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Open2C23T-Oscilloscope',
          Accept: 'application/vnd.github+json'
        },
        timeout: 10000
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(fetchJson(res.headers.location));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: { 'User-Agent': 'Open2C23T-Oscilloscope' },
        timeout: 30000
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(downloadFile(res.headers.location, destPath));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const out = fs.createWriteStream(destPath);
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(destPath)));
        out.on('error', (err) => {
          try { fs.rmSync(destPath, { force: true }); } catch (e) {}
          reject(err);
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

function normalizeFirmwareTag(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^(?:openscope|open2c23t)\s*/i, '');
  const match = cleaned.match(/v?(\d+(?:\.\d+)+)/i);
  return match ? match[1] : null;
}

function isSameFirmwareVersion(installedVersion, targetTagOrFilename) {
  const a = normalizeFirmwareTag(installedVersion);
  const b = normalizeFirmwareTag(targetTagOrFilename);
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

async function fetchAndDownloadLatestOpenScope(targetHw, cacheDir, channel = 'neoscope', currentVersion = null) {
  const hw = fwFlasher.normalizeHwRev(targetHw);
  if (!hw) {
    return { ok: false, reason: 'hw_unknown' };
  }

  const resolvedChannel = FIRMWARE_CHANNELS[channel] ? channel : 'neoscope';
  try {
    const release = await fetchJson(getReleaseApiUrl(resolvedChannel));
    const tag = (release && release.tag_name) || '';
    if (currentVersion && tag && isSameFirmwareVersion(currentVersion, tag)) {
      return { ok: false, reason: 'already_up_to_date', tag, hw, channel: resolvedChannel };
    }
    const asset = pickOpenScopeAsset(release && release.assets, hw);
    if (!asset) {
      return { ok: false, reason: 'asset_missing', hw, channel: resolvedChannel };
    }
    fs.mkdirSync(cacheDir, { recursive: true });
    const destPath = path.join(cacheDir, path.basename(asset.name));
    await downloadFile(asset.browser_download_url, destPath);
    const validation = fwFlasher.validateFirmwareFile(destPath, hw);
    return {
      ok: true,
      channel: resolvedChannel,
      tag: release.tag_name || asset.name,
      filePath: destPath,
      validation
    };
  } catch (err) {
    return { ok: false, reason: 'network_error', message: err.message };
  }
}

module.exports = {
  OPENSCOPE_RELEASES_API,
  NEOSCOPE_RELEASES_API,
  FIRMWARE_CHANNELS,
  getReleaseApiUrl,
  pickOpenScopeAsset,
  normalizeFirmwareTag,
  isSameFirmwareVersion,
  fetchAndDownloadLatestOpenScope
};
