const test = require('node:test');
const assert = require('node:assert');
const serialPorts = require('../src/serial_ports');

test('sortComPorts deduplicates, uppercases and sorts numerically', () => {
  assert.deepStrictEqual(
    serialPorts.sortComPorts(['com10', 'COM4', 'com2', 'COM4', 'invalid', '']),
    ['COM2', 'COM4', 'COM10']
  );
});

test('parseSerialCommOutput extracts active COM ports from reg.exe SERIALCOMM output', () => {
  const sample = [
    '',
    'HKEY_LOCAL_MACHINE\\HARDWARE\\DEVICEMAP\\SERIALCOMM',
    '    \\Device\\USBSER000    REG_SZ    COM4',
    '    \\Device\\VCP0    REG_SZ    COM12',
    ''
  ].join('\r\n');
  assert.deepStrictEqual(serialPorts.parseSerialCommOutput(sample), ['COM4', 'COM12']);
  assert.deepStrictEqual(serialPorts.parseSerialCommOutput(''), []);
});

test('parseBluetoothPortsFromSerialComm identifies Bluetooth modem ports only', () => {
  const sample = [
    'HKEY_LOCAL_MACHINE\\HARDWARE\\DEVICEMAP\\SERIALCOMM',
    '    \\Device\\USBSER000    REG_SZ    COM5',
    '    \\Device\\BthModem0    REG_SZ    COM8',
    '    \\Device\\Bluetooth_1  REG_SZ    COM9'
  ].join('\r\n');
  assert.deepStrictEqual(serialPorts.parseBluetoothPortsFromSerialComm(sample), ['COM8', 'COM9']);
});

test('parseUsbEnumKeys and parsePortNamesFromReg extract VID_2E3C&PID_5720 ports only', () => {
  const enumOut = [
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5720',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5720&MI_01',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5740',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_0483&PID_5740'
  ].join('\r\n');
  assert.deepStrictEqual(serialPorts.parseUsbEnumKeys(enumOut), [
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5720',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5720&MI_01'
  ]);

  const portOut = [
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2E3C&PID_5720&MI_01\\6&34717737&0&0001\\Device Parameters',
    '    PortName    REG_SZ    COM4'
  ].join('\r\n');
  assert.deepStrictEqual(serialPorts.parsePortNamesFromReg(portOut), ['COM4']);
});

test('parseServiceEnumInstances and is2c23tInstanceId isolate live 2E3C:5720 devices', () => {
  const svcEnum = [
    'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\usbser\\Enum',
    '    Count    REG_DWORD    0x2',
    '    NextInstance    REG_DWORD    0x2',
    '    0    REG_SZ    USB\\VID_2E3C&PID_5720&MI_01\\6&34717737&0&0001',
    '    1    REG_SZ    USB\\VID_2E3C&PID_5740\\123456'
  ].join('\r\n');
  const instances = serialPorts.parseServiceEnumInstances(svcEnum);
  assert.deepStrictEqual(instances, [
    'USB\\VID_2E3C&PID_5720&MI_01\\6&34717737&0&0001',
    'USB\\VID_2E3C&PID_5740\\123456'
  ]);
  assert.strictEqual(serialPorts.is2c23tInstanceId(instances[0]), true);
  assert.strictEqual(serialPorts.is2c23tInstanceId(instances[1]), false);
  assert.strictEqual(serialPorts.is2c23tInstanceId('USB\\VID_1A86&PID_7523\\5&1'), false);
});

test('normalizePreferredPort validates AUTO vs COMx cleanly', () => {
  assert.strictEqual(serialPorts.normalizePreferredPort(null), 'AUTO');
  assert.strictEqual(serialPorts.normalizePreferredPort(''), 'AUTO');
  assert.strictEqual(serialPorts.normalizePreferredPort('auto'), 'AUTO');
  assert.strictEqual(serialPorts.normalizePreferredPort(' com4 '), 'COM4');
  assert.strictEqual(serialPorts.normalizePreferredPort('COM12'), 'COM12');
  assert.strictEqual(serialPorts.normalizePreferredPort('LPT1'), 'AUTO');
});

test('pickTargetPort handles AUTO matching, manual override, unplugged and registry fallback', () => {
  assert.strictEqual(
    serialPorts.pickTargetPort({
      activePorts: ['COM1', 'COM4', 'COM10'],
      vidPorts: ['COM3', 'COM10', 'COM4'],
      preferredPort: 'AUTO'
    }),
    'COM4'
  );
  assert.strictEqual(
    serialPorts.pickTargetPort({
      activePorts: ['COM1'],
      vidPorts: ['COM4'],
      preferredPort: 'AUTO'
    }),
    null
  );
  assert.strictEqual(
    serialPorts.pickTargetPort({
      activePorts: ['COM1', 'COM7'],
      vidPorts: ['COM4'],
      preferredPort: 'com7'
    }),
    'COM7'
  );
  assert.strictEqual(
    serialPorts.pickTargetPort({
      activePorts: ['COM1'],
      vidPorts: [],
      preferredPort: 'COM7'
    }),
    null
  );
  assert.strictEqual(
    serialPorts.pickTargetPort({
      activePorts: null,
      vidPorts: [],
      preferredPort: 'COM7'
    }),
    'COM7'
  );
});

test('parseTcpTarget, normalizePreferredPort, and parseWifiBridgeBeacon support WLAN bridge targets', () => {
  assert.deepStrictEqual(serialPorts.parseTcpTarget('tcp:192.168.178.42:2323'), {
    host: '192.168.178.42',
    tcpPort: 2323,
    target: 'TCP:192.168.178.42:2323'
  });
  assert.strictEqual(serialPorts.parseTcpTarget('TCP:999.0.0.1:2323'), null);
  assert.strictEqual(serialPorts.normalizePreferredPort(' tcp:192.168.178.42:2323 '), 'TCP:192.168.178.42:2323');

  assert.deepStrictEqual(
    serialPorts.parseWifiBridgeBeacon('FNIRSI-2C23T-BRIDGE,192.168.178.42,2323,Lenovo Tab M10'),
    {
      port: 'TCP:192.168.178.42:2323',
      host: '192.168.178.42',
      tcpPort: 2323,
      label: 'Lenovo Tab M10',
      isWifiBridge: true
    }
  );
  assert.strictEqual(serialPorts.parseWifiBridgeBeacon('UNRELATED,1,2,3'), null);
});
