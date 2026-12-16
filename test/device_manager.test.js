const test = require('node:test');
const assert = require('node:assert/strict');
const deviceManager = require('../src/device_manager');

test('classifyDrive detects empty OpenScope drive by USB disk descriptor', () => {
  const drive = {
    DeviceID: 'F:',
    VolumeName: '',
    FileSystem: 'FAT',
    FreeSpace: 8347648,
    Size: 8359936,
    UsbModel: 'F2C23T W25Q RAW FLASH USB Device'
  };
  const result = deviceManager.classifyDrive(drive, ['System Volume Information']);
  assert.equal(result.connected, true);
  assert.equal(result.mode, 'OPENSCOPE');
  assert.equal(result.driveLetter, 'F:\\');
  assert.equal(result.firmwareVersion, 'OpenScope 2C23T');
});

test('classifyDrive recognises stock FNIRSI USB storage without assuming OpenScope', () => {
  const drive = {
    DeviceID: '/Volumes/NO NAME',
    Mountpoint: '/Volumes/NO NAME',
    VolumeName: 'NO NAME',
    DriveType: 2,
    UsbModel: 'FNIRSI 2C23T',
    DevicePath: '/dev/disk4'
  };

  const result = deviceManager.classifyDrive(
    drive,
    ['img_01.bmp', 'img_02.bmp']
  );

  assert.equal(result.connected, true);
  assert.equal(result.mode, 'UNKNOWN');
  assert.equal(result.driveLetter, '/Volumes/NO NAME');
  assert.equal(result.firmwareVersion, 'FNIRSI 2C23T (firmware unknown)');
});

test('classifyDrive detects Bootloader drive via Ready.TXT', () => {
  const drive = { DeviceID: 'F:', VolumeName: '', FreeSpace: 1000, Size: 2000 };
  const result = deviceManager.classifyDrive(drive, ['Ready.TXT']);
  assert.equal(result.connected, true);
  assert.equal(result.mode, 'BOOTLOADER');
  assert.equal(result.firmwareVersion, 'IAP Bootloader');
});

test('classifyDrive parses OpenScope boot_hw4.txt firmware and CRC32', () => {
  const drive = { DeviceID: 'G:', VolumeName: '2C23T', FreeSpace: 5000, Size: 8000 };
  const result = deviceManager.classifyDrive(
    drive,
    ['boot_hw4.txt'],
    () => 'Firmware: v2026.11.7\r\nCRC32: 0xABCDEF01\r\n'
  );
  assert.equal(result.connected, true);
  assert.equal(result.mode, 'OPENSCOPE');
  assert.equal(result.firmwareVersion, 'OpenScope v2026.11.7');
  assert.equal(result.bootloaderCrc, '0xABCDEF01');
});

test('classifyDrive ignores ordinary non-F2C23T drives', () => {
  const drive = {
    DeviceID: 'C:',
    VolumeName: 'Windows',
    UsbModel: null
  };
  const result = deviceManager.classifyDrive(drive, ['Users', 'Windows']);
  assert.equal(result, null);
});

test('classifyDrive preserves a Linux mountpoint as the device path', () => {
  const drive = {
    DeviceID: '/media/paul/2C23T',
    Mountpoint: '/media/paul/2C23T',
    VolumeName: '2C23T',
    UsbModel: 'F2C23T W25Q RAW FLASH'
  };
  const result = deviceManager.classifyDrive(drive, ['boot_hw4.txt']);
  assert.equal(result.connected, true);
  assert.equal(result.mode, 'OPENSCOPE');
  assert.equal(result.driveLetter, '/media/paul/2C23T');
});

test('parseLinuxBlockDevices finds mounted scope storage through a partition', () => {
  const result = deviceManager.parseLinuxBlockDevices({
    blockdevices: [
      {
        name: 'sdb',
        kname: 'sdb',
        type: 'disk',
        tran: 'usb',
        vendor: 'F2C23T',
        model: 'W25Q RAW FLASH',
        children: [
          {
            name: 'sdb1',
            kname: 'sdb1',
            mountpoint: '/media/paul/FNIRSI',
            fstype: 'vfat',
            size: '8388608',
            fsavail: '7340032',
            label: 'FNIRSI'
          }
        ]
      },
      {
        name: 'sdc',
        kname: 'sdc',
        tran: 'usb',
        vendor: 'Other',
        model: 'Disk',
        mountpoint: '/media/paul/OTHER'
      }
    ]
  });

test('getScreenshots ignores macOS AppleDouble metadata files', () => {
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fnirsi-test-'));

    try {
        fs.writeFileSync(path.join(dir, 'img_01.bmp'), Buffer.from('BM'));
        fs.writeFileSync(path.join(dir, '._img_01.bmp'), Buffer.from('metadata'));

        const previousStatus = deviceManager.currentStatus;

        try {
          deviceManager.currentStatus = {
            connected: true,
            driveLetter: dir
          };

          const screenshots = deviceManager.getScreenshots();

          assert.equal(screenshots.length, 1);
          assert.equal(screenshots[0].filename, 'img_01.bmp');
        } finally {
          deviceManager.currentStatus = previousStatus;
        }
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
});

test('flashFirmware rejects firmware writing on macOS', async () => {
      if (process.platform !== 'darwin') return;

      const result = await deviceManager.flashFirmware(
        '/nonexistent/test.bin',
        'HW4.0'
      );

      assert.deepEqual(result, {
        success: false,
        error: 'Firmware flashing is not supported on macOS.'
      });
});
test('saveWaveformCsv rejects device writes on macOS', () => {
      if (process.platform !== 'darwin') return;

      assert.throws(
        () => deviceManager.saveWaveformCsv('TEST', [0, 128, 255]),
        /Writing waveform files to FNIRSI storage is not supported on macOS/
      );
});


  assert.deepEqual(result, [
    {
      DeviceID: '/media/paul/FNIRSI',
      Mountpoint: '/media/paul/FNIRSI',
      VolumeName: 'FNIRSI',
      FileSystem: 'vfat',
      FreeSpace: 7340032,
      Size: 8388608,
      DriveType: 2,
      UsbModel: 'F2C23T W25Q RAW FLASH',
      DevicePath: '/dev/sdb1'
    }
  ]);
});
