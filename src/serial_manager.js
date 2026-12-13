// FNIRSI 2C23T Studio - Serial Telemetry Manager
// Cross-platform USB-CDC discovery and streaming

const fs = require('fs');
const path = require('path');
const { StringDecoder } = require('string_decoder');
const { SerialPort } = require('serialport');
const { t } = require('./i18n/main');
const { isStreamStalled, nextWatchdogMark } = require('./stream_watchdog');
const serialPorts = require('./serial_ports');

const MAX_LOG_BYTES = 5 * 1024 * 1024;

class SerialManager {
  constructor({ SerialPortClass = SerialPort, listPorts = null } = {}) {
    this.currentPort = null;
    this.preferredPort = 'AUTO';
    this.detecting = false;
    this.worker = null;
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
    this.SerialPortClass = SerialPortClass;
    this.portLister = listPorts;
    this.lineBuffer = '';
    this.lineDecoder = new StringDecoder('utf8');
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
    return Boolean(this.worker);
  }

  async listPorts() {
    return serialPorts.listAllAvailablePorts(this.portLister || undefined);
  }

  detectPort() {
    return serialPorts.detectTargetPort(this.preferredPort, this.portLister || undefined);
  }

  start(onLine, onStatus, onLog) {
    this.onLineCallback = onLine;
    this.onStatusCallback = onStatus;
    this.onLogCallback = onLog;
    this.isRunning = true;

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
      const port = await this.detectPort();
      if (!this.isRunning || this.hasActiveConnection()) return;
      if (port) {
        this.currentPort = port;
        this.spawnWorker(port);
      } else if (this.onStatusCallback) {
        this.onStatusCallback({ connected: false, port: null });
      }
    } catch (e) {
      this.emitLog('error', t('serial.detect_error', { message: e.message }));
    } finally {
      this.detecting = false;
    }
  }

  spawnWorker(port) {
    if (this.worker) return;
    this.lastLineAt = 0;

    try {
      this.emitLog('info', t('serial.init_port', { port }));
      const connection = new this.SerialPortClass({
        path: port,
        baudRate: 115200,
        autoOpen: false,
        dataBits: 8,
        parity: 'none',
        stopBits: 1,
        hupcl: true
      });
      this.worker = connection;
      this.lineBuffer = '';
      this.lineDecoder = new StringDecoder('utf8');

      connection.on('open', () => {
        if (this.worker !== connection) {
          try {
            connection.close();
          } catch (e) {}
          return;
        }
        if (process.platform === 'win32' && typeof connection.set === 'function') {
          connection.set({ dtr: true, rts: true }, (setError) => {
            if (setError && this.worker === connection) {
              this.emitLog('error', t('serial.worker_error', { message: setError.message }));
            }
          });
        }
        this.emitLog('info', t('serial.connected', { port }));
        if (this.onStatusCallback) {
          this.onStatusCallback({ connected: true, port });
        }
      });
      connection.on('data', (chunk) => this.handleSerialData(connection, chunk));
      connection.on('error', (error) => this.handleWorkerError(connection, port, error));
      connection.on('close', () => this.handleWorkerClose(connection));

      connection.open();
    } catch (err) {
      this.emitLog('error', t('serial.worker_start_failed', { message: err.message }));
      this.worker = null;
      if (this.onStatusCallback) {
        this.onStatusCallback({ connected: false, port: null });
      }
    }
  }

  handleSerialData(connection, chunk) {
    if (this.worker !== connection) return;
    const text = Buffer.isBuffer(chunk) ? this.lineDecoder.write(chunk) : String(chunk || '');
    this.lineBuffer += text;
    const lines = this.lineBuffer.split(/\r\n|\n|\r/);
    this.lineBuffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      this.lastLineAt = nextWatchdogMark(line, this.lastLineAt, Date.now());
      if (this.shouldLogRx(line)) this.emitLog('rx', line);
      if (this.onLineCallback) {
        this.onLineCallback(line);
      }
    }
  }

  handleWorkerError(connection, port, error) {
    if (this.worker !== connection) return;
    const wasOpen = Boolean(connection.isOpen);
    this.worker = null;
    const message = error && error.message ? error.message : String(error);
    this.emitLog(
      'error',
      wasOpen
        ? t('serial.receive_error', { message })
        : t('serial.open_error', { port, message })
    );
    if (wasOpen) {
      try {
        connection.close();
      } catch (e) {}
    }
    if (this.onStatusCallback) {
      this.onStatusCallback({ connected: false, port: null });
    }
  }

  handleWorkerClose(connection) {
    if (this.worker !== connection) return;
    this.worker = null;
    const remaining = this.lineDecoder.end();
    if (remaining) {
      this.lineBuffer += remaining;
    }
    this.emitLog('info', t('serial.disconnected'));
    if (this.onStatusCallback) {
      this.onStatusCallback({ connected: false, port: null });
    }
  }

  killWorker() {
    const connection = this.worker;
    this.worker = null;
    if (connection) {
      if (connection.isOpen) {
        try {
          connection.close((error) => {
            if (error) {
              this.emitLog('error', t('serial.worker_error', { message: error.message }));
            }
          });
        } catch (error) {
          this.emitLog('error', t('serial.worker_error', { message: error.message }));
        }
      } else if (typeof connection.destroy === 'function') {
        try {
          connection.destroy();
        } catch (error) {
          if (error && error.code !== 'ERR_STREAM_DESTROYED') {
            this.emitLog('error', t('serial.worker_error', { message: error.message }));
          }
        }
      }
    }
    if (this.onStatusCallback) {
      this.onStatusCallback({ connected: false, port: null });
    }
  }

  sendCommand(cmd) {
    const cleanCmd = String(cmd || '').trim();
    if (!cleanCmd) return { success: false, error: 'Empty command' };

    if (this.worker && this.worker.isOpen && typeof this.worker.write === 'function') {
      try {
        if (/^(MODE:(DMM|GEN)|UPD\?)/i.test(cleanCmd)) {
          this.lastLineAt = 0;
        }
        this.worker.write(cleanCmd + '\n', (error) => {
          if (error) {
            this.emitLog('error', t('serial.send_error', { message: error.message }));
          }
        });
        this.emitLog('tx', cleanCmd);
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
module.exports.SerialManager = SerialManager;
