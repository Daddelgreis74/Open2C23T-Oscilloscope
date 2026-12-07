// FNIRSI 2C23T Studio - Serial Telemetry Manager
// Automatic COM port detection and high-performance full-duplex C# worker for USB-CDC streaming

const { spawn, exec } = require('child_process');
const net = require('net');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const { t } = require('./i18n/main');
const { isStreamStalled, nextWatchdogMark } = require('./stream_watchdog');
const serialPorts = require('./serial_ports');

const MAX_LOG_BYTES = 5 * 1024 * 1024;

class SerialManager {
  constructor() {
    this.currentPort = null;
    this.preferredPort = 'AUTO';
    this.detecting = false;
    this.worker = null;
    this.tcpSocket = null;
    this.udpSocket = null;
    this.discoveredBridges = new Map();
    this.isRunning = false;
    this.pollTimer = null;
    this.onLineCallback = null;
    this.onStatusCallback = null;
    this.onLogCallback = null;
    this.watchdogTimer = null;
    this.lastLineAt = 0;
    this.maxLogBytes = MAX_LOG_BYTES;
    this.logWriteCount = 0;
    this.logFilePath = path.join(process.cwd(), 'dmm_telemetry.log');
  }

  rotateLogIfNeeded(force = false) {
    if (!force && this.maxLogBytes >= 65536 && (this.logWriteCount % 100) !== 0) return;
    try {
      const stat = fs.statSync(this.logFilePath);
      if (stat.size >= this.maxLogBytes) {
        const oldPath = `${this.logFilePath}.old`;
        try { fs.rmSync(oldPath, { force: true }); } catch (e) {}
        fs.renameSync(this.logFilePath, oldPath);
      }
    } catch (e) {}
  }

  setLogDirectory(dirPath) {
    if (!dirPath) return;
    try {
      fs.mkdirSync(dirPath, { recursive: true });
    } catch (e) {}
    this.logFilePath = path.join(dirPath, 'dmm_telemetry.log');
    this.rotateLogIfNeeded(true);
  }

  logToFile(line) {
    try {
      this.logWriteCount++;
      this.rotateLogIfNeeded(false);
      fs.appendFileSync(this.logFilePath, `[${new Date().toISOString()}] ${line}\r\n`, 'utf8');
    } catch (e) {}
  }

  setPreferredPort(port) {
    this.preferredPort = serialPorts.normalizePreferredPort(port);
    if (this.isRunning) {
      this.killWorker();
      this.checkAndConnect();
    }
    return this.preferredPort;
  }

  hasActiveConnection() {
    return Boolean(this.worker || (this.tcpSocket && !this.tcpSocket.destroyed));
  }

  async listPorts() {
    const base = await serialPorts.listAllAvailablePorts();
    const wifiBridges = this.getDiscoveredWifiBridges();
    return {
      ports: [...base.ports, ...wifiBridges],
      autoPort: base.autoPort || (wifiBridges[0] ? wifiBridges[0].port : null)
    };
  }

  getDiscoveredWifiBridges() {
    const now = Date.now();
    const active = [];
    for (const [key, entry] of this.discoveredBridges.entries()) {
      if (now - entry.lastSeen > 8000) {
        this.discoveredBridges.delete(key);
        continue;
      }
      active.push({
        port: entry.port,
        host: entry.host,
        tcpPort: entry.tcpPort,
        label: entry.label,
        isWifiBridge: true
      });
    }
    return active;
  }

  startWifiDiscovery() {
    if (this.udpSocket) return;
    try {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('message', (msg) => {
        const parsed = serialPorts.parseWifiBridgeBeacon(msg.toString('utf8'));
        if (parsed) {
          this.discoveredBridges.set(parsed.port, { ...parsed, lastSeen: Date.now() });
        }
      });
      sock.on('error', () => {
        // Ignore discovery socket errors (e.g. firewall / port busy)
      });
      sock.bind(serialPorts.WIFI_BRIDGE_UDP_PORT, () => {
        try {
          sock.setBroadcast(true);
        } catch (e) {}
      });
      this.udpSocket = sock;
    } catch (e) {
      this.udpSocket = null;
    }
  }

  stopWifiDiscovery() {
    if (this.udpSocket) {
      try { this.udpSocket.close(); } catch (e) {}
      this.udpSocket = null;
    }
    this.discoveredBridges.clear();
  }

  // Scan Windows Registry first (~50 ms) with PowerShell PnP fallback for 2C23T COM Port (VID: 2E3C)
  detectPort() {
    return serialPorts.detectTargetPort(this.preferredPort);
  }

  start(onLine, onStatus, onLog) {
    this.onLineCallback = onLine;
    this.onStatusCallback = onStatus;
    this.onLogCallback = onLog;
    this.isRunning = true;
    this.startWifiDiscovery();

    this.checkAndConnect();
    this.pollTimer = setInterval(() => {
      if (this.isRunning && !this.hasActiveConnection()) {
        this.checkAndConnect();
      }
    }, 2500);

    // A port that stays open while the stream goes quiet means the reader is
    // wedged: restart it rather than show a frozen trace.
    this.watchdogTimer = setInterval(() => {
      if (!this.isRunning || !this.hasActiveConnection()) return;
      if (!isStreamStalled({ connected: true, lastLineAt: this.lastLineAt, now: Date.now() })) return;
      const seconds = Math.round((Date.now() - this.lastLineAt) / 1000);
      this.lastLineAt = 0;
      this.emitLog('error', t('serial.stream_stalled', { seconds }));
      this.killWorker();
    }, 1000);
  }

  // Scope frames arrive about 15 times a second and are long: log at most one of each kind per second
  // so the log file and the serial monitor stay light (the lines are still processed).
  shouldLogRx(line) {
    const m = /^\$(SCOPE|WAVE),?(\d?)/.exec(line);
    if (!m) return true;
    const key = m[1] + m[2];
    const now = Date.now();
    this.lastRxLog = this.lastRxLog || {};
    if (now - (this.lastRxLog[key] || 0) < 1000) return false;
    this.lastRxLog[key] = now;
    return true;
  }

  emitLog(type, text) {
    const time = new Date().toLocaleTimeString() + '.' + String(new Date().getMilliseconds()).padStart(3, '0');
    this.logToFile(`${type.toUpperCase()}: ${text}`);
    if (this.onLogCallback) {
      this.onLogCallback({ type, text, time });
    }
  }

  async checkAndConnect() {
    if (!this.isRunning || this.hasActiveConnection() || this.detecting) return;
    this.detecting = true;

    try {
      const explicitTcp = serialPorts.parseTcpTarget(this.preferredPort);
      if (explicitTcp) {
        if (!this.isRunning || this.hasActiveConnection()) return;
        this.currentPort = explicitTcp.target;
        this.connectTcp(explicitTcp.host, explicitTcp.tcpPort);
        return;
      }

      const port = await this.detectPort();
      if (!this.isRunning || this.hasActiveConnection()) return;
      if (port) {
        this.currentPort = port;
        this.spawnWorker(port);
      } else if (this.preferredPort === 'AUTO') {
        const bridges = this.getDiscoveredWifiBridges();
        if (bridges.length > 0) {
          this.currentPort = bridges[0].port;
          this.connectTcp(bridges[0].host, bridges[0].tcpPort);
        } else if (this.onStatusCallback) {
          this.onStatusCallback({ connected: false, port: null });
        }
      } else if (this.onStatusCallback) {
        this.onStatusCallback({ connected: false, port: null });
      }
    } catch (e) {
      this.emitLog('error', t('serial.detect_error', { message: e.message }));
    } finally {
      this.detecting = false;
    }
  }

  connectTcp(host, tcpPort) {
    if (this.hasActiveConnection()) return;
    this.lastLineAt = 0;
    const displayLabel = `WLAN ${host}`;
    this.emitLog('info', t('serial.init_port', { port: displayLabel }));

    let lineBuffer = '';
    const socket = net.createConnection({ host, port: tcpPort });
    socket.setNoDelay(true);
    socket.setEncoding('utf8');
    this.tcpSocket = socket;

    socket.on('connect', () => {
      if (this.tcpSocket !== socket) return;
      this.emitLog('info', t('serial.connected', { port: displayLabel }));
      if (this.onStatusCallback) {
        this.onStatusCallback({ connected: true, port: displayLabel });
      }
      this.sendCommand('VER?');
    });

    socket.on('data', (chunk) => {
      if (this.tcpSocket !== socket) return;
      lineBuffer += chunk;
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop();
      for (const line of lines) {
        const rxLine = line.trim();
        if (!rxLine) continue;
        this.lastLineAt = nextWatchdogMark(rxLine, this.lastLineAt, Date.now());
        if (this.shouldLogRx(rxLine)) this.emitLog('rx', rxLine);
        if (this.onLineCallback) {
          this.onLineCallback(rxLine);
        }
      }
    });

    socket.on('error', (err) => {
      this.emitLog('error', t('serial.open_error', { port: displayLabel, message: err.message }));
    });

    socket.on('close', () => {
      if (this.tcpSocket === socket) {
        this.tcpSocket = null;
        this.emitLog('info', t('serial.disconnected'));
        if (this.onStatusCallback) {
          this.onStatusCallback({ connected: false, port: null });
        }
      }
    });
  }

  spawnWorker(port) {
    if (this.worker) return;
    this.lastLineAt = 0;

    const psScript = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$code = @'
using System;
using System.Collections.Generic;
using System.IO.Ports;
using System.Text;
using System.Threading;

public class DmmSerialWorker {
    private static SerialPort port;
    private static volatile bool running = true;
    // Only the main loop is allowed to touch the port. Writing from the stdin
    // thread while a read was pending aborted that read (ERROR_OPERATION_ABORTED)
    // and the telemetry went silent for good, so commands are queued instead.
    private static readonly Queue<string> txQueue = new Queue<string>();
    private static readonly object txLock = new object();

    public static void Run(string portName) {
        try {
            Console.OutputEncoding = new UTF8Encoding(false);
            Console.InputEncoding = new UTF8Encoding(false);
            port = new SerialPort(portName, 115200, Parity.None, 8, StopBits.One);
            port.DtrEnable = true;
            port.RtsEnable = true;
            port.ReadTimeout = 400;
            port.WriteTimeout = 1500;
            port.Open();

            Console.WriteLine("[CONNECTED]:" + portName);
            Console.Out.Flush();

            Thread readerThread = new Thread(() => {
                while (running) {
                    try {
                        string cmd = Console.ReadLine();
                        if (cmd == null) break;
                        cmd = cmd.Trim();
                        if (cmd.Length > 0) {
                            lock (txLock) { txQueue.Enqueue(cmd); }
                        }
                    } catch (Exception ex) {
                        Console.WriteLine("[ERR_TX]:" + ex.Message);
                        Console.Out.Flush();
                    }
                }
            });
            readerThread.IsBackground = true;
            readerThread.Start();

            while (running && port != null && port.IsOpen) {
                string pending = null;
                lock (txLock) { if (txQueue.Count > 0) pending = txQueue.Dequeue(); }
                if (pending != null) {
                    try {
                        port.WriteLine(pending);
                        Console.WriteLine("[TX]:" + pending);
                        Console.Out.Flush();
                    } catch (Exception ex) {
                        Console.WriteLine("[ERR_TX]:" + ex.Message);
                        Console.Out.Flush();
                    }
                    continue;
                }

                try {
                    string line = port.ReadLine();
                    if (!string.IsNullOrEmpty(line)) {
                        Console.WriteLine("[RX]:" + line.Trim());
                        Console.Out.Flush();
                    }
                } catch (TimeoutException) {
                } catch (Exception ex) {
                    Console.WriteLine("[ERR_RX]:" + ex.Message);
                    Console.Out.Flush();
                    break;
                }
            }
        } catch (Exception ex) {
            Console.WriteLine("[ERR_OPEN]:" + ex.Message);
            Console.Out.Flush();
        } finally {
            running = false;
            if (port != null) {
                try { if (port.IsOpen) port.Close(); } catch {}
                try { port.Dispose(); } catch {}
            }
            Console.WriteLine("[DISCONNECTED]");
            Console.Out.Flush();
        }
    }
}
'@
Add-Type -TypeDefinition $code
[DmmSerialWorker]::Run("${port}")
`;

    try {
      this.emitLog('info', t('serial.init_port', { port }));

      this.worker = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      this.worker.stdout.setEncoding('utf8');
      this.worker.stderr.setEncoding('utf8');

      let lineBuffer = '';

      this.worker.stdout.on('data', (chunk) => {
        lineBuffer += chunk;
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed.startsWith('[CONNECTED]:')) {
            const connectedPort = trimmed.substring(12);
            this.emitLog('info', t('serial.connected', { port: connectedPort }));
            if (this.onStatusCallback) {
              this.onStatusCallback({ connected: true, port: connectedPort });
            }
          } else if (trimmed.startsWith('[RX]:')) {
            const rxLine = trimmed.substring(5);
            this.lastLineAt = nextWatchdogMark(rxLine, this.lastLineAt, Date.now());
            if (this.shouldLogRx(rxLine)) this.emitLog('rx', rxLine);
            if (this.onLineCallback) {
              this.onLineCallback(rxLine);
            }
          } else if (trimmed.startsWith('[TX]:')) {
            const txCmd = trimmed.substring(5);
            this.emitLog('tx', txCmd);
          } else if (trimmed.startsWith('[ERR_OPEN]:')) {
            this.emitLog('error', t('serial.open_error', { port, message: trimmed.substring(11) }));
          } else if (trimmed.startsWith('[ERR_TX]:')) {
            this.emitLog('error', t('serial.send_error', { message: trimmed.substring(9) }));
          } else if (trimmed.startsWith('[ERR_RX]:')) {
            this.emitLog('error', t('serial.receive_error', { message: trimmed.substring(9) }));
          } else if (trimmed === '[DISCONNECTED]') {
            this.emitLog('info', t('serial.disconnected'));
            if (this.onStatusCallback) {
              this.onStatusCallback({ connected: false, port: null });
            }
          } else {
            this.emitLog('info', trimmed);
          }
        }
      });

      this.worker.stderr.on('data', (data) => {
        const err = String(data).trim();
        if (err) this.emitLog('error', `PS Error: ${err}`);
      });

      this.worker.on('exit', () => {
        this.worker = null;
        if (this.onStatusCallback) {
          this.onStatusCallback({ connected: false, port: null });
        }
      });

      this.worker.on('error', (err) => {
        this.emitLog('error', t('serial.worker_error', { message: err.message }));
        this.worker = null;
        if (this.onStatusCallback) {
          this.onStatusCallback({ connected: false, port: null });
        }
      });
    } catch (err) {
      this.emitLog('error', t('serial.worker_start_failed', { message: err.message }));
      this.worker = null;
    }
  }

  // Kills the worker but leaves the manager running, so the 2500 ms poll
  // timer reconnects on its own.
  killWorker() {
    if (this.tcpSocket) {
      const sock = this.tcpSocket;
      this.tcpSocket = null;
      try { sock.destroy(); } catch (e) {}
    }
    if (this.worker && this.worker.pid) {
      try {
        exec(`taskkill /pid ${this.worker.pid} /f /t`);
      } catch (e) {}
      this.worker = null;
    }
    if (this.onStatusCallback) {
      this.onStatusCallback({ connected: false, port: null });
    }
  }

  sendCommand(cmd) {
    const cleanCmd = String(cmd || '').trim();
    if (!cleanCmd) return { success: false, error: 'Empty command' };

    if (this.tcpSocket && !this.tcpSocket.destroyed && this.tcpSocket.writable) {
      try {
        if (/^(MODE:(DMM|GEN)|UPD\?)/i.test(cleanCmd)) {
          this.lastLineAt = 0;
        }
        this.tcpSocket.write(cleanCmd + '\n');
        this.emitLog('tx', cleanCmd);
        return { success: true };
      } catch (e) {
        this.emitLog('error', t('serial.send_failed', { cmd, message: e.message }));
        return { success: false, error: e.message };
      }
    }

    if (this.worker && this.worker.stdin && this.worker.stdin.writable) {
      try {
        if (/^(MODE:(DMM|GEN)|UPD\?)/i.test(cleanCmd)) {
          this.lastLineAt = 0;
        }
        this.worker.stdin.write(cleanCmd + '\n');
        return { success: true };
      } catch (e) {
        this.emitLog('error', t('serial.send_failed', { cmd, message: e.message }));
        return { success: false, error: e.message };
      }
    }
    this.emitLog('error', t('serial.cmd_dropped', { cmd }));
    return { success: false, error: 'Not connected' };
  }

  stop() {
    this.isRunning = false;
    this.stopWifiDiscovery();
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    this.killWorker();
  }
}

module.exports = new SerialManager();
