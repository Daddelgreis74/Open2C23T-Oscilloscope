const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { t } = require('./i18n/main');
const fwFlasher = require('./fw_flasher');
const { listMacDrives } = require('./macos_drives');

function byteValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function parseLinuxBlockDevices(raw) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const drives = [];

  function visit(node, parent = {}) {
    if (!node || typeof node !== 'object') return;
    const transport = node.tran || parent.transport || '';
    const vendor = String(node.vendor || parent.vendor || '').trim();
    const model = String(node.model || parent.model || '').trim();
    const usbModel = `${vendor} ${model}`.trim();
    const isScopeDevice = transport === 'usb' && /F2C23T|FNIRSI/i.test(usbModel);
    const rawMountpoints = node.mountpoints !== undefined
      ? node.mountpoints
      : node.mountpoint !== undefined
        ? node.mountpoint
        : [];
    const mountpoints = Array.isArray(rawMountpoints) ? rawMountpoints : [rawMountpoints];

    if (isScopeDevice) {
      for (const rawMountpoint of mountpoints) {
        const mountpoint = String(rawMountpoint || '').trim();
        if (!mountpoint) continue;
        drives.push({
          DeviceID: mountpoint,
          Mountpoint: mountpoint,
          VolumeName: String(node.label || '').trim(),
          FileSystem: String(node.fstype || '').trim(),
          FreeSpace: byteValue(node.fsavail),
          Size: byteValue(node.size),
          DriveType: 2,
          UsbModel: usbModel,
          DevicePath: `/dev/${node.kname || node.name}`
        });
      }
    }

    const inherited = {
      transport,
      vendor,
      model
    };
    for (const child of node.children || []) {
      visit(child, inherited);
    }
  }

  for (const node of parsed && parsed.blockdevices || []) {
    visit(node);
  }
  return drives.filter((drive, index, all) =>
    all.findIndex((other) =>
      other.DeviceID === drive.DeviceID && other.DevicePath === drive.DevicePath
    ) === index
  );
}

class DeviceManager {
  constructor() {
    this.currentStatus = {
      connected: false,
      mode: 'DISCONNECTED', // 'DISCONNECTED' | 'OPENSCOPE' | 'STOCK' | 'BOOTLOADER'
      driveLetter: null,
      volumeName: null,
      hwVersion: 'Unknown',
      bootloaderCrc: null,
      firmwareVersion: null,
      freeSpace: null,
      totalSpace: null,
      files: []
    };
    this.lastFilesHash = '';
    this.scanning = false;
    this.usbModels = {};
    this.usbModelSignature = null;
  }

  driveRoot(d) {
    const mountpoint = String(d && (d.Mountpoint || d.DeviceID) || '').trim();
    if (!mountpoint) return '';
    if (/^[A-Za-z]:$/.test(mountpoint)) return mountpoint + '\\';
    return mountpoint;
  }

  classifyDrive(d, dirFiles = [], readFileText = () => '') {
    const root = this.driveRoot(d);
    if (!root) return null;
    const lowerFiles = new Set(dirFiles.map((f) => String(f).toLowerCase()));
    const hasFile = (name) => lowerFiles.has(name.toLowerCase());
    const volumeName = d.VolumeName || '';

    // 1. Check BootLoader Mode: Drive has Ready.TXT or VolumeName "FNIRSI IAP"
    if (hasFile('ready.txt') || volumeName.toUpperCase().includes('FNIRSI')) {
      return {
        connected: true,
        mode: 'BOOTLOADER',
        driveLetter: root,
        volumeName: volumeName || 'FNIRSI IAP',
        hwVersion: 'BootLoader Mode (ready to flash)',
        firmwareVersion: 'IAP Bootloader',
        bootloaderCrc: null,
        freeSpace: d.FreeSpace ?? null,
        totalSpace: d.Size ?? null,
        files: dirFiles
      };
    }

    // 2. Check OpenScope / Runtime Mode: Marker files, USB disk descriptor, or BMP screenshots
    const hasBootHw4 = hasFile('boot_hw4.txt') || hasFile('boot_hw4.bin');
    const hasBootOld = hasFile('boot_old.txt') || hasFile('boot_old.bin');
    const isF2c23tUsb = !!(d.UsbModel && /F2C23T|FNIRSI/i.test(d.UsbModel));
    const bmpFiles = dirFiles.filter((f) => String(f).toLowerCase().endsWith('.bmp'));

    if (hasBootHw4 || hasBootOld || isF2c23tUsb || (bmpFiles.length > 0 && volumeName !== 'Windows')) {
      let hw = 'HW: V0.4 (Gowin GW1N-UV2 FPGA)';
      let fw = 'OpenScope';
      let crc = null;
      let mode = 'OPENSCOPE';

      if (hasBootHw4) {
        try {
          const bootFile = dirFiles.find((f) => String(f).toLowerCase() === 'boot_hw4.txt');
          const txt = bootFile ? readFileText(bootFile) : '';
          const matchFw = txt.match(/Firmware:\s*([^\r\n]+)/i);
          const matchCrc = txt.match(/CRC32:\s*([^\r\n]+)/i);
          if (matchFw) fw = 'OpenScope ' + matchFw[1].trim();
          if (matchCrc) crc = matchCrc[1].trim();
        } catch (e) {}
      } else if (hasBootOld) {
        hw = 'HW: <= V0.3 (AGM AG1KLP FPGA)';
      } else if (isF2c23tUsb) {
        hw = 'HW: F2C23T (USB)';

        if (/F2C23T.*W25Q RAW FLASH/i.test(d.UsbModel)) {
          mode = 'OPENSCOPE';
          fw = 'OpenScope 2C23T';
        } else {
          mode = 'UNKNOWN';
          fw = 'FNIRSI 2C23T (firmware unknown)';
        }
      } else {
        mode = 'STOCK';
        fw = 'FNIRSI Stock Firmware';
      }

      return {
        connected: true,
        mode,
        driveLetter: root,
        volumeName: volumeName || 'FNIRSI 2C23T',
        hwVersion: hw,
        firmwareVersion: fw,
        bootloaderCrc: crc,
        freeSpace: d.FreeSpace ?? null,
        totalSpace: d.Size ?? null,
        files: dirFiles
      };
    }

    return null;
  }

  runPowerShell(script) {
    return new Promise((resolve) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script],
        { timeout: 10000, encoding: 'utf8' },
        (err, stdout) => {
          if (err || !stdout || !stdout.trim()) return resolve(null);
          try {
            resolve(JSON.parse(stdout.trim()));
          } catch (e) {
            resolve(null);
          }
        }
      );
    });
  }

  listLinuxDrives() {
    return new Promise((resolve, reject) => {
      execFile(
        'lsblk',
        [
          '--json',
          '--bytes',
          '--output',
          'NAME,KNAME,TYPE,TRAN,VENDOR,MODEL,MOUNTPOINT,FSTYPE,SIZE,FSAVAIL,LABEL'
        ],
        { timeout: 10000, encoding: 'utf8' },
        (error, stdout) => {
          if (error) return reject(error);
          try {
            resolve(parseLinuxBlockDevices(stdout));
          } catch (parseError) {
            reject(parseError);
          }
        }
      );
    });
  }

  // The logical drives, as the operating system already knows them. This stays
  // on the host side, so it is safe to run on every poll.
  listLogicalDrives() {
    if (process.platform === 'darwin') {
      return Promise.resolve(listMacDrives());
    }
    if (process.platform === 'linux') {
      return this.listLinuxDrives();
    }
    if (process.platform === 'win32') {
      return this.runPowerShell([
        '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
        'Get-CimInstance Win32_LogicalDisk | ForEach-Object {',
        '  [PSCustomObject]@{ DeviceID = $_.DeviceID; VolumeName = $_.VolumeName; FileSystem = $_.FileSystem; FreeSpace = $_.FreeSpace; Size = $_.Size; DriveType = $_.DriveType }',
        '} | ConvertTo-Json -Compress'
      ].join('; '));
    }
    return Promise.resolve([]);
  }

  // Which drive letter sits behind which USB disk, so that a 2C23T drive with
  // no marker file on it is still recognised.
  //
  // Enumerating the physical disks makes Windows interrogate the device, and
  // the firmware serves USB storage and the CDC telemetry from the same loop:
  // running this every 1500 ms silenced the live stream every 15 to 40
  // seconds. The answer only changes when a drive appears or disappears, so it
  // is cached and refreshed on that event alone.
  readUsbModelMap() {
    return this.runPowerShell([
      '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
      '$usb = @{}',
      "Get-CimInstance Win32_DiskDrive | Where-Object { $_.Model -match 'F2C23T|FNIRSI' -or $_.PNPDeviceID -match 'F2C23T|FNIRSI' } | ForEach-Object {",
      '  $m = $_.Model',
      '  Get-CimAssociatedInstance -InputObject $_ -ResultClassName Win32_DiskPartition | ForEach-Object {',
      '    Get-CimAssociatedInstance -InputObject $_ -ResultClassName Win32_LogicalDisk | ForEach-Object {',
      '      if ($_.DeviceID) { $usb[$_.DeviceID.ToUpper()] = $m }',
      '    }',
      '  }',
      '}',
      '$usb | ConvertTo-Json -Compress'
    ].join('; '));
  }

  // Fingerprint of the removable drives. The USB model map can only change
  // when this does, so it decides when the expensive scan has to run again.
  removableSignature(drives) {
    return (drives || [])
      .filter((d) => d && Number(d.DriveType) === 2)
      .map((d) => `${String(d.DeviceID || '').toUpperCase()}|${d.VolumeName || ''}|${d.Size || ''}`)
      .sort()
      .join(';');
  }

  markDisconnected() {
    this.currentStatus = {
      ...this.currentStatus,
      connected: false,
      mode: 'DISCONNECTED',
      driveLetter: null,
      bootloaderCrc: null,
      firmwareVersion: null,
      hwVersion: 'Unknown',
      files: []
    };
    return this.currentStatus;
  }

  // Scan mounted drives with the host platform's device APIs.
  async scanDrives() {
    if (this.scanning) {
      return this.currentStatus;
    }
    this.scanning = true;

    try {
      let drives = await this.listLogicalDrives();
      if (!drives) return this.markDisconnected();
      if (!Array.isArray(drives)) drives = [drives];

      const signature = this.removableSignature(drives);
      if (process.platform === 'win32' && signature !== this.usbModelSignature) {
        const map = await this.readUsbModelMap();
        if (map) {
          this.usbModels = map;
          this.usbModelSignature = signature;
        }
      }
      for (const d of drives) {
        const key = d && d.DeviceID ? d.DeviceID.toUpperCase() : '';
        if (key && this.usbModels[key]) d.UsbModel = this.usbModels[key];
      }

      let detected = null;
      for (const d of drives) {
        const root = this.driveRoot(d);
        if (!root) continue;

        try {
          if (!fs.existsSync(root)) continue;
          const dirFiles = fs.readdirSync(root);
          const match = this.classifyDrive(d, dirFiles, (name) =>
            fs.readFileSync(path.join(root, name), 'utf8')
          );
          if (match) {
            detected = match;
            break;
          }
        } catch (e) {
          // Drive read failed (e.g. CD-ROM or locked), skip
        }
      }

      if (detected) {
        this.currentStatus = { ...this.currentStatus, ...detected };
        return this.currentStatus;
      }
      return this.markDisconnected();
    } catch (e) {
      console.error('Device scan failed:', e);
      return this.markDisconnected();
    } finally {
      this.scanning = false;
    }
  }

  // Get all screenshots (.bmp) with metadata & base64 preview
  getScreenshots() {
    if (!this.currentStatus.connected || !this.currentStatus.driveLetter) {
      return [];
    }

    const root = this.currentStatus.driveLetter;
    const results = [];

    try {
      const searchDirs = [root];
      const bmpSubdir = path.join(root, 'BMP');
      if (fs.existsSync(bmpSubdir)) searchDirs.push(bmpSubdir);

      for (const dir of searchDirs) {
        if (!fs.existsSync(dir)) continue;
        const files = fs.readdirSync(dir);
        for (const f of files) {
            if (!f.startsWith('._') && f.toLowerCase().endsWith('.bmp')) {
            const fullPath = path.join(dir, f);
            const stats = fs.statSync(fullPath);
            const data = fs.readFileSync(fullPath);
            results.push({
              filename: f,
              fullPath: fullPath,
              size: stats.size,
              mtime: stats.mtime,
              previewBase64: 'data:image/bmp;base64,' + data.toString('base64')
            });
          }
        }
      }
    } catch (e) {
      console.error('Error reading screenshots:', e);
    }

    return results.sort((a, b) => b.mtime - a.mtime);
  }

  // Save custom CSV waveform to 2C23T root directory (for OpenScope Arbitrary Gen)
  saveWaveformCsv(filename, pointsArray, maxMv = 2500) {
    if (process.platform === 'darwin') {
        throw new Error('Writing waveform files to FNIRSI storage is not supported on macOS.');
    }
    if (!this.currentStatus.connected || !this.currentStatus.driveLetter) {
      throw new Error(t('device.no_drive'));
    }

    const cleanName = filename.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 8);
    const targetPath = path.join(this.currentStatus.driveLetter, `${cleanName}.CSV`);

    // OpenScope DDS erwartet 8-Bit DAC Werte (0 bis 255).
    // Falls pointsArray in mV (0..2500) vorliegt, normieren wir sauber auf 0..255:
    let csvContent = pointsArray.map(p => {
      let v = typeof p === 'number' ? p : parseFloat(p);
      if (maxMv > 255) {
        v = Math.round((v / maxMv) * 255);
      } else {
        v = Math.round(v);
      }
      return Math.max(0, Math.min(255, v));
    }).join('\r\n');
    fs.writeFileSync(targetPath, csvContent, 'utf8');

    return {
      success: true,
      path: targetPath,
      name: `${cleanName}.CSV`,
      points: pointsArray.length
    };
  }

  async flashFirmware(sourcePath, targetHw) {
      if (process.platform === 'darwin') {
        return {
          success: false,
          error: 'Firmware flashing is not supported on macOS.'
        };
      }
    if (!this.currentStatus.connected || !this.currentStatus.driveLetter) {
      throw new Error(t('device.no_drive'));
    }

    const hw = targetHw || this.currentStatus.hwVersion;
    const validation = fwFlasher.validateFirmwareFile(sourcePath, hw);
    if (!validation.ok) {
      return { success: false, validation };
    }

    if (typeof this.currentStatus.freeSpace === 'number' && this.currentStatus.freeSpace < validation.size + 4096) {
      return {
        success: false,
        validation: {
          ...validation,
          ok: false,
          reason: 'no_space'
        }
      };
    }

    const buffer = await fs.promises.readFile(sourcePath);
    const targetPath = path.join(this.currentStatus.driveLetter, validation.filename);
    if (this.currentStatus.mode === 'BOOTLOADER') {
      await fwFlasher.writeFirmwareBootloader(targetPath, buffer);
    } else {
      await fwFlasher.writeFirmwareFlushed(targetPath, buffer);
    }

    return {
      success: true,
      targetPath,
      filename: validation.filename,
      size: validation.size,
      validation
    };
  }
}

module.exports = new DeviceManager();
module.exports.parseLinuxBlockDevices = parseLinuxBlockDevices;
