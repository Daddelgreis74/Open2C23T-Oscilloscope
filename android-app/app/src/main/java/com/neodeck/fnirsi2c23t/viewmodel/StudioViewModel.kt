package com.neodeck.fnirsi2c23t.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.neodeck.fnirsi2c23t.BuildConfig
import com.neodeck.fnirsi2c23t.audio.ContinuityBuzzer
import com.neodeck.fnirsi2c23t.i18n.AppLanguage
import com.neodeck.fnirsi2c23t.i18n.AppStringsProvider
import com.neodeck.fnirsi2c23t.printer.BluetoothThermalPrinter
import com.neodeck.fnirsi2c23t.printer.LabReceiptRenderer
import com.neodeck.fnirsi2c23t.printer.PrinterConnectionState
import com.neodeck.fnirsi2c23t.printer.ThermalEscPosEncoder
import com.neodeck.fnirsi2c23t.printer.ThermalPrinterDevice
import com.neodeck.fnirsi2c23t.protocol.DmmFunction
import com.neodeck.fnirsi2c23t.protocol.GeneratorWave
import com.neodeck.fnirsi2c23t.protocol.InstrumentTab
import com.neodeck.fnirsi2c23t.protocol.OpenScopeProtocol
import com.neodeck.fnirsi2c23t.protocol.TelemetryEvent
import com.neodeck.fnirsi2c23t.updater.AppUpdater
import com.neodeck.fnirsi2c23t.updater.UpdateInfo
import com.neodeck.fnirsi2c23t.usb.UsbConnectionState
import com.neodeck.fnirsi2c23t.usb.UsbSerialClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

data class DmmUiState(
    val activeFunction: DmmFunction = DmmFunction.AUTO,
    val valueText: String = "----",
    val unitText: String = "",
    val subtypeText: String = "AUTO",
    val statusText: String = "WAIT",
    val hold: Boolean = false,
    val relEnabled: Boolean = false,
    val relBaseline: Double = 0.0,
    val autoRange: Boolean = true,
    val buzzerEnabled: Boolean = true,
    val beepActive: Boolean = false,
    val minVal: Double? = null,
    val maxVal: Double? = null,
    val avgVal: Double? = null,
    val sampleCount: Int = 0,
    val sumVal: Double = 0.0,
    val trend: List<Double> = emptyList(),
)

data class ScopeUiState(
    val timebase: String = "500us",
    val ch1Vdiv: String = "1.0V",
    val ch2Vdiv: String = "1.0V",
    val ch1Freq: String = "--",
    val ch1Vpp: String = "--",
    val ch2Freq: String = "--",
    val ch2Vpp: String = "--",
    val running: Boolean = true,
    val ch1Enabled: Boolean = true,
    val ch2Enabled: Boolean = false,
    val ch1Wave: List<Int> = emptyList(),
    val ch2Wave: List<Int> = emptyList(),
    val showCh1: Boolean = true,
    val showCh2: Boolean = true,
    val ch1OffsetDiv: Float = 1.5f,
    val ch2OffsetDiv: Float = -1.5f,
    val xOffsetDiv: Float = 0f,
    val xZoom: Float = 1f,
    val ch1Dc: Boolean = true,
    val ch2Dc: Boolean = true,
    val triggerMode: Int = 0,
    val triggerSource: Int = 1,
    val triggerEdge: Int = 0,
    val triggerLevel: Int = 128,
)

data class GeneratorUiState(
    val running: Boolean = false,
    val frequencyHz: Int = 1000,
    val wave: GeneratorWave = GeneratorWave.SINE,
    val amplitudeV: Float = 3.0f,
    val dutyPercent: Int = 50,
    val sweepMode: Int = 0,
    val sweepMs: Int = 1000,
    val sweepStartHz: Int = 100,
    val sweepStopHz: Int = 10000,
    val fmMode: Int = 0,
    val fmWave: Int = 0,
    val fmHz: Int = 5,
)

data class UpdateUiState(
    val dialogOpen: Boolean = false,
    val checking: Boolean = false,
    val downloading: Boolean = false,
    val progressPct: Int = 0,
    val available: UpdateInfo? = null,
    val errorText: String? = null,
    val needsInstallPermission: Boolean = false,
    val downloadedApk: File? = null,
)

data class PrinterUiState(
    val dialogOpen: Boolean = false,
    val pairedDevices: List<ThermalPrinterDevice> = emptyList(),
    val connection: PrinterConnectionState = PrinterConnectionState.Disconnected,
    val density: Int = 1,
    val paperWidthPx: Int = 384,
    val printing: Boolean = false,
    val statusMessage: String? = null,
)

data class StudioUiState(
    val language: AppLanguage = AppLanguage.EN,
    val selectedTab: InstrumentTab = InstrumentTab.DMM,
    val connection: UsbConnectionState = UsbConnectionState.Disconnected,
    val firmwareVersion: String = "",
    val hardwareRev: String = "",
    val dmm: DmmUiState = DmmUiState(),
    val scope: ScopeUiState = ScopeUiState(),
    val generator: GeneratorUiState = GeneratorUiState(),
    val update: UpdateUiState = UpdateUiState(),
    val printer: PrinterUiState = PrinterUiState(),
)

class StudioViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val _uiState = MutableStateFlow(
        StudioUiState(
            language = AppLanguage.resolve(prefs.getString(KEY_APP_LANG, null)),
            printer = PrinterUiState(
                density = prefs.getInt(KEY_PRINTER_DENSITY, 1).coerceIn(0, 2),
                paperWidthPx = if (prefs.getInt(KEY_PRINTER_WIDTH, 384) == 576) 576 else 384,
            ),
        )
    )
    val uiState: StateFlow<StudioUiState> = _uiState.asStateFlow()

    @Volatile
    private var deviceModeKnown = false
    @Volatile
    private var lastExplicitModeAtMs = 0L

    private fun nowMs(): Long = System.nanoTime() / 1_000_000L

    private val buzzer = ContinuityBuzzer()
    private val thermalPrinter = BluetoothThermalPrinter(application.applicationContext)
    private val usbClient = UsbSerialClient(
        context = application.applicationContext,
        onStateChanged = { connState ->
            if (connState !is UsbConnectionState.Connected) {
                buzzer.stop()
                deviceModeKnown = false
                lastExplicitModeAtMs = 0L
            }
            _uiState.update { state ->
                state.copy(
                    connection = connState,
                    dmm = if (connState !is UsbConnectionState.Connected) {
                        state.dmm.copy(beepActive = false, statusText = "WAIT")
                    } else {
                        state.dmm
                    },
                )
            }
        },
        onLineReceived = ::handleTelemetryLine,
    )

    init {
        try {
            usbClient.register()
        } catch (_: Exception) {
        }
        viewModelScope.launch {
            try {
                usbClient.connectBestDevice()
            } catch (e: Exception) {
                _uiState.update { it.copy(connection = UsbConnectionState.Error(e.message ?: "USB init error")) }
            }
        }
        checkForUpdate(silent = true)
        viewModelScope.launch {
            thermalPrinter.connectionState.collect { pState ->
                _uiState.update { it.copy(printer = it.printer.copy(connection = pState)) }
            }
        }
    }

    fun openPrinterDialog() {
        refreshPairedPrinters()
        _uiState.update { it.copy(printer = it.printer.copy(dialogOpen = true, statusMessage = null)) }
    }

    fun closePrinterDialog() {
        _uiState.update { it.copy(printer = it.printer.copy(dialogOpen = false)) }
    }

    fun refreshPairedPrinters() {
        val devices = thermalPrinter.loadBondedDevices()
        _uiState.update { it.copy(printer = it.printer.copy(pairedDevices = devices)) }
    }

    fun setPrinterDensity(density: Int) {
        val clamped = density.coerceIn(0, 2)
        prefs.edit().putInt(KEY_PRINTER_DENSITY, clamped).apply()
        _uiState.update { it.copy(printer = it.printer.copy(density = clamped)) }
    }

    fun setPrinterPaperWidth(widthPx: Int) {
        val safe = if (widthPx == 576) 576 else 384
        prefs.edit().putInt(KEY_PRINTER_WIDTH, safe).apply()
        _uiState.update { it.copy(printer = it.printer.copy(paperWidthPx = safe)) }
    }

    fun renderScopeForSystemPrint(): android.graphics.Bitmap {
        val snap = _uiState.value
        return LabReceiptRenderer.renderScopeReceipt(
            scope = snap.scope,
            firmwareVersion = snap.firmwareVersion,
            hardwareRev = snap.hardwareRev,
            timestamp = currentTimestamp(),
            widthPx = 960,
        )
    }

    fun renderDmmForSystemPrint(): android.graphics.Bitmap {
        val snap = _uiState.value
        val strings = AppStringsProvider.forLanguage(snap.language)
        val modeLabel = strings.dmmFunctionLabels[snap.dmm.activeFunction] ?: snap.dmm.activeFunction.name
        return LabReceiptRenderer.renderDmmReceipt(
            dmm = snap.dmm,
            modeLabel = modeLabel,
            firmwareVersion = snap.firmwareVersion,
            hardwareRev = snap.hardwareRev,
            timestamp = currentTimestamp(),
            widthPx = 960,
        )
    }

    private fun buildEscPosPayload(bmp: android.graphics.Bitmap, widthPx: Int, density: Int): ByteArray {
        val raster = ThermalEscPosEncoder.bitmapToEscPosRaster(bmp, targetWidth = widthPx, feedLines = 8)
        return if (density == 0 || density == 2) {
            ThermalEscPosEncoder.setDensity(density) + raster
        } else {
            raster
        }
    }

    fun printTestReceipt() {
        val snap = _uiState.value
        if (snap.printer.printing) return
        val strings = AppStringsProvider.forLanguage(snap.language)
        _uiState.update { it.copy(printer = it.printer.copy(printing = true, statusMessage = strings.printerPrinting)) }
        viewModelScope.launch {
            try {
                if (thermalPrinter.connectionState.value !is PrinterConnectionState.Connected) {
                    val savedAddr = prefs.getString(KEY_PRINTER_ADDR, null)
                    if (!savedAddr.isNullOrBlank()) thermalPrinter.connect(savedAddr)
                }
                val bmp = LabReceiptRenderer.renderTestReceipt(
                    widthPx = snap.printer.paperWidthPx,
                    timestamp = currentTimestamp(),
                )
                val payload = buildEscPosPayload(bmp, snap.printer.paperWidthPx, snap.printer.density)
                bmp.recycle()
                val res = thermalPrinter.sendBytes(payload)
                _uiState.update {
                    it.copy(
                        printer = it.printer.copy(
                            printing = false,
                            statusMessage = res.fold(
                                onSuccess = { strings.printerDone },
                                onFailure = { err -> err.message ?: "Print error" },
                            ),
                        )
                    )
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(printer = it.printer.copy(printing = false, statusMessage = e.message)) }
            }
        }
    }

    fun connectPrinter(address: String) {
        prefs.edit().putString(KEY_PRINTER_ADDR, address).apply()
        viewModelScope.launch {
            thermalPrinter.connect(address)
        }
    }

    fun disconnectPrinter() {
        viewModelScope.launch {
            thermalPrinter.disconnect()
        }
    }

    private fun currentTimestamp(): String =
        SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault()).format(Date())

    fun printScopeReceipt() {
        val snap = _uiState.value
        if (snap.printer.printing) return
        val strings = AppStringsProvider.forLanguage(snap.language)
        _uiState.update { it.copy(printer = it.printer.copy(printing = true, statusMessage = strings.printerPrinting)) }
        viewModelScope.launch {
            try {
                if (thermalPrinter.connectionState.value !is PrinterConnectionState.Connected) {
                    val savedAddr = prefs.getString(KEY_PRINTER_ADDR, null)
                    if (!savedAddr.isNullOrBlank()) {
                        thermalPrinter.connect(savedAddr)
                    }
                }
                val bmp = LabReceiptRenderer.renderScopeReceipt(
                    scope = snap.scope,
                    firmwareVersion = snap.firmwareVersion,
                    hardwareRev = snap.hardwareRev,
                    timestamp = currentTimestamp(),
                    widthPx = snap.printer.paperWidthPx,
                )
                val payload = buildEscPosPayload(bmp, snap.printer.paperWidthPx, snap.printer.density)
                bmp.recycle()
                val res = thermalPrinter.sendBytes(payload)
                _uiState.update {
                    it.copy(
                        printer = it.printer.copy(
                            printing = false,
                            statusMessage = res.fold(
                                onSuccess = { strings.printerDone },
                                onFailure = { err -> err.message ?: "Print error" },
                            ),
                        )
                    )
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(printer = it.printer.copy(printing = false, statusMessage = e.message)) }
            }
        }
    }

    fun printDmmReceipt() {
        val snap = _uiState.value
        if (snap.printer.printing) return
        val strings = AppStringsProvider.forLanguage(snap.language)
        val modeLabel = strings.dmmFunctionLabels[snap.dmm.activeFunction] ?: snap.dmm.activeFunction.name
        _uiState.update { it.copy(printer = it.printer.copy(printing = true, statusMessage = strings.printerPrinting)) }
        viewModelScope.launch {
            try {
                if (thermalPrinter.connectionState.value !is PrinterConnectionState.Connected) {
                    val savedAddr = prefs.getString(KEY_PRINTER_ADDR, null)
                    if (!savedAddr.isNullOrBlank()) {
                        thermalPrinter.connect(savedAddr)
                    }
                }
                val bmp = LabReceiptRenderer.renderDmmReceipt(
                    dmm = snap.dmm,
                    modeLabel = modeLabel,
                    firmwareVersion = snap.firmwareVersion,
                    hardwareRev = snap.hardwareRev,
                    timestamp = currentTimestamp(),
                    widthPx = snap.printer.paperWidthPx,
                )
                val payload = buildEscPosPayload(bmp, snap.printer.paperWidthPx, snap.printer.density)
                bmp.recycle()
                val res = thermalPrinter.sendBytes(payload)
                _uiState.update {
                    it.copy(
                        printer = it.printer.copy(
                            printing = false,
                            statusMessage = res.fold(
                                onSuccess = { strings.printerDone },
                                onFailure = { err -> err.message ?: "Print error" },
                            ),
                        )
                    )
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(printer = it.printer.copy(printing = false, statusMessage = e.message)) }
            }
        }
    }

    fun openUpdateDialog() {
        _uiState.update { it.copy(update = it.update.copy(dialogOpen = true)) }
        if (_uiState.value.update.available == null && !_uiState.value.update.checking) {
            checkForUpdate(silent = false)
        }
    }

    fun closeUpdateDialog() {
        _uiState.update { it.copy(update = it.update.copy(dialogOpen = false)) }
    }

    fun checkForUpdate(silent: Boolean = false) {
        if (_uiState.value.update.checking || _uiState.value.update.downloading) return
        _uiState.update {
            it.copy(
                update = it.update.copy(
                    checking = true,
                    errorText = if (silent) it.update.errorText else null,
                )
            )
        }
        viewModelScope.launch {
            val result = AppUpdater.checkForUpdate(BuildConfig.VERSION_NAME)
            _uiState.update { state ->
                result.fold(
                    onSuccess = { info ->
                        state.copy(
                            update = state.update.copy(
                                checking = false,
                                available = info,
                                errorText = null,
                            )
                        )
                    },
                    onFailure = { err ->
                        state.copy(
                            update = state.update.copy(
                                checking = false,
                                errorText = if (silent) null else (err.message ?: "Error"),
                            )
                        )
                    },
                )
            }
        }
    }

    fun downloadAndInstallUpdate() {
        val current = _uiState.value.update
        val existing = current.downloadedApk
        if (existing != null && existing.exists()) {
            val started = AppUpdater.installApk(getApplication(), existing)
            _uiState.update { it.copy(update = it.update.copy(needsInstallPermission = !started)) }
            return
        }

        val info = current.available ?: return
        if (current.downloading) return
        _uiState.update {
            it.copy(
                update = it.update.copy(
                    downloading = true,
                    progressPct = 0,
                    errorText = null,
                    needsInstallPermission = false,
                )
            )
        }
        viewModelScope.launch {
            val res = AppUpdater.downloadApk(getApplication(), info) { pct ->
                _uiState.update { it.copy(update = it.update.copy(progressPct = pct)) }
            }
            res.fold(
                onSuccess = { file ->
                    val started = AppUpdater.installApk(getApplication(), file)
                    _uiState.update {
                        it.copy(
                            update = it.update.copy(
                                downloading = false,
                                downloadedApk = file,
                                needsInstallPermission = !started,
                            )
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            update = it.update.copy(
                                downloading = false,
                                errorText = err.message ?: "Download error",
                            )
                        )
                    }
                },
            )
        }
    }

    fun setLanguage(lang: AppLanguage) {
        prefs.edit().putString(KEY_APP_LANG, lang.code).apply()
        _uiState.update { it.copy(language = lang) }
    }

    fun connectUsb(device: android.hardware.usb.UsbDevice? = null) {
        viewModelScope.launch {
            try {
                usbClient.connectBestDevice(device)
            } catch (e: Exception) {
                _uiState.update { it.copy(connection = UsbConnectionState.Error(e.message ?: "USB connect error")) }
            }
        }
    }

    fun disconnectUsb() {
        usbClient.disconnect()
    }

    fun selectTab(tab: InstrumentTab) {
        deviceModeKnown = true
        lastExplicitModeAtMs = nowMs()
        if (tab != InstrumentTab.DMM) {
            buzzer.stop()
        }
        _uiState.update { state ->
            state.copy(
                selectedTab = tab,
                dmm = if (tab != InstrumentTab.DMM) state.dmm.copy(beepActive = false) else state.dmm,
            )
        }
        usbClient.sendCommand("MODE:${tab.wireMode}")
        if (tab == InstrumentTab.SCOPE) {
            usbClient.sendCommand("SCOPE:STATE?")
        }
        if (tab == InstrumentTab.GENERATOR) {
            usbClient.sendCommand("GEN:?")
        }
    }

    fun selectDmmFunction(fn: DmmFunction) {
        buzzer.stop()
        _uiState.update { state ->
            state.copy(
                dmm = state.dmm.copy(
                    activeFunction = fn,
                    valueText = "----",
                    unitText = fn.defaultUnit,
                    subtypeText = fn.defaultSubtype,
                    statusText = "WAIT",
                    hold = false,
                    minVal = null,
                    maxVal = null,
                    avgVal = null,
                    sampleCount = 0,
                    sumVal = 0.0,
                    trend = emptyList(),
                    relEnabled = false,
                    relBaseline = 0.0,
                    beepActive = false,
                )
            )
        }
        usbClient.sendCommand(fn.wireCommand)
    }

    fun toggleHold() {
        var nextHold = false
        _uiState.update { state ->
            nextHold = !state.dmm.hold
            state.copy(dmm = state.dmm.copy(hold = nextHold))
        }
        usbClient.sendCommand("DMM:HOLD:${if (nextHold) 1 else 0}")
    }

    fun toggleRel() {
        var nextRel = false
        _uiState.update { state ->
            nextRel = !state.dmm.relEnabled
            val current = state.dmm.valueText.replace(',', '.').toDoubleOrNull() ?: 0.0
            state.copy(
                dmm = state.dmm.copy(
                    relEnabled = nextRel,
                    relBaseline = if (nextRel) current else 0.0,
                )
            )
        }
        usbClient.sendCommand("DMM:REL:${if (nextRel) 1 else 0}")
    }

    fun toggleAutoRange() {
        _uiState.update { state ->
            state.copy(dmm = state.dmm.copy(autoRange = !state.dmm.autoRange))
        }
    }

    fun toggleBuzzer() {
        var nextEnabled = true
        _uiState.update { state ->
            nextEnabled = !state.dmm.buzzerEnabled
            state.copy(dmm = state.dmm.copy(buzzerEnabled = nextEnabled))
        }
        if (!nextEnabled) buzzer.stop()
    }

    fun resetDmmStats() {
        _uiState.update { state ->
            state.copy(
                dmm = state.dmm.copy(
                    minVal = null,
                    maxVal = null,
                    avgVal = null,
                    sampleCount = 0,
                    sumVal = 0.0,
                    trend = emptyList(),
                )
            )
        }
    }

    fun sendScopeKey(key: String) {
        usbClient.sendCommand("KEY:$key")
    }

    fun triggerScreenshot() {
        usbClient.sendCommand("SHOT")
    }

    fun setScopeShowCh1(show: Boolean) {
        _uiState.update { it.copy(scope = it.scope.copy(showCh1 = show, ch1Enabled = show)) }
        usbClient.sendCommand("SCOPE:CH:1,${if (show) 1 else 0}")
    }

    fun setScopeShowCh2(show: Boolean) {
        _uiState.update { it.copy(scope = it.scope.copy(showCh2 = show, ch2Enabled = show)) }
        usbClient.sendCommand("SCOPE:CH:2,${if (show) 1 else 0}")
    }

    fun setScopeTrigger(mode: Int, source: Int, edge: Int) {
        val m = mode.coerceIn(0, 3)
        val s = if (source == 2) 2 else 1
        val e = if (edge != 0) 1 else 0
        val level = _uiState.value.scope.triggerLevel.coerceIn(0, 255)
        _uiState.update {
            it.copy(
                scope = it.scope.copy(
                    triggerMode = m,
                    triggerSource = s,
                    triggerEdge = e,
                )
            )
        }
        usbClient.sendCommand("SCOPE:TRIG:$m,$s,$e,$level")
    }

    fun toggleScopeCoupling(channel: Int) {
        val ch = if (channel == 2) 2 else 1
        val nextDc = if (ch == 1) !_uiState.value.scope.ch1Dc else !_uiState.value.scope.ch2Dc
        _uiState.update {
            it.copy(
                scope = if (ch == 1) it.scope.copy(ch1Dc = nextDc) else it.scope.copy(ch2Dc = nextDc)
            )
        }
        usbClient.sendCommand("SCOPE:COUP:$ch,${if (nextDc) 1 else 0}")
    }

    fun openDeviceSettings() {
        usbClient.sendCommand("MODE:SETTINGS")
    }

    fun setScopeCh1Offset(div: Float) {
        _uiState.update { it.copy(scope = it.scope.copy(ch1OffsetDiv = div.coerceIn(-3.5f, 3.5f))) }
    }

    fun setScopeCh2Offset(div: Float) {
        _uiState.update { it.copy(scope = it.scope.copy(ch2OffsetDiv = div.coerceIn(-3.5f, 3.5f))) }
    }

    fun setScopeXOffset(div: Float) {
        _uiState.update { it.copy(scope = it.scope.copy(xOffsetDiv = div.coerceIn(-6f, 6f))) }
    }

    fun setScopeXZoom(zoom: Float) {
        val allowed = if (zoom == 1f || zoom == 2f || zoom == 4f) zoom else 1f
        _uiState.update { it.copy(scope = it.scope.copy(xZoom = allowed)) }
    }

    fun resetScopeView() {
        _uiState.update {
            it.copy(
                scope = it.scope.copy(
                    ch1OffsetDiv = 1.5f,
                    ch2OffsetDiv = -1.5f,
                    xOffsetDiv = 0f,
                    xZoom = 1f,
                )
            )
        }
    }

    fun setGeneratorRunning(run: Boolean) {
        _uiState.update { it.copy(generator = it.generator.copy(running = run)) }
        usbClient.sendCommand(if (run) "GEN:RUN" else "GEN:STOP")
    }

    fun setGeneratorWave(wave: GeneratorWave) {
        _uiState.update { it.copy(generator = it.generator.copy(wave = wave)) }
        usbClient.sendCommand("GEN:WAVE:${wave.wireId}")
    }

    fun setGeneratorFrequency(freqHz: Int) {
        val clamped = freqHz.coerceIn(1, 2_000_000)
        _uiState.update { it.copy(generator = it.generator.copy(frequencyHz = clamped)) }
        usbClient.sendCommand("GEN:FREQ:$clamped")
    }

    fun setGeneratorAmplitude(volts: Float) {
        val clamped = volts.coerceIn(0.1f, 3.3f)
        val tenths = (clamped * 10f).roundToInt().coerceIn(1, 33)
        _uiState.update { it.copy(generator = it.generator.copy(amplitudeV = clamped)) }
        usbClient.sendCommand("GEN:AMP:$tenths")
    }

    fun setGeneratorSweep(mode: Int, ms: Int, startHz: Int, stopHz: Int) {
        val m = mode.coerceIn(0, 2)
        val t = ms.coerceIn(1, 9999)
        val s1 = startHz.coerceIn(1, 2_000_000)
        val s2 = stopHz.coerceIn(1, 2_000_000)
        _uiState.update {
            it.copy(
                generator = it.generator.copy(
                    sweepMode = m,
                    sweepMs = t,
                    sweepStartHz = s1,
                    sweepStopHz = s2,
                    fmMode = if (m > 0) 0 else it.generator.fmMode,
                )
            )
        }
        usbClient.sendCommand("GEN:SWEEP:$m,$t,$s1,$s2")
    }

    fun setGeneratorFm(mode: Int, wave: Int, hz: Int) {
        val m = mode.coerceIn(0, 1)
        val w = wave.coerceIn(0, 2)
        val f = hz.coerceIn(1, 10)
        _uiState.update {
            it.copy(
                generator = it.generator.copy(
                    fmMode = m,
                    fmWave = w,
                    fmHz = f,
                    sweepMode = if (m > 0) 0 else it.generator.sweepMode,
                )
            )
        }
        usbClient.sendCommand("GEN:FM:$m,$w,$f")
    }

    fun setGeneratorDuty(dutyPct: Int) {
        val clamped = dutyPct.coerceIn(1, 99)
        _uiState.update { it.copy(generator = it.generator.copy(dutyPercent = clamped)) }
        usbClient.sendCommand("GEN:DUTY:$clamped")
    }

    private fun handleTelemetryLine(line: String) {
        try {
            handleTelemetryLineUnsafe(line)
        } catch (_: Exception) {
            // Ignore malformed serial telemetry frames instead of crashing
        }
    }

    private fun handleTelemetryLineUnsafe(line: String) {
        val event = OpenScopeProtocol.parseLine(line) ?: return
        val now = nowMs()
        val msSinceExplicit = if (lastExplicitModeAtMs == 0L) Long.MAX_VALUE else (now - lastExplicitModeAtMs)
        val targetTab = OpenScopeProtocol.resolveTabSync(event, deviceModeKnown, msSinceExplicit)

        if (event is TelemetryEvent.Mode) {
            deviceModeKnown = true
            lastExplicitModeAtMs = now
            if (event.tab != InstrumentTab.DMM) {
                buzzer.stop()
            }
            _uiState.update { state ->
                state.copy(
                    selectedTab = event.tab,
                    dmm = if (event.tab != InstrumentTab.DMM) state.dmm.copy(beepActive = false) else state.dmm,
                )
            }
            return
        }
        if (targetTab != null) {
            deviceModeKnown = true
        }

        when (event) {
            is TelemetryEvent.Mode -> Unit

            is TelemetryEvent.Version -> {
                _uiState.update {
                    it.copy(firmwareVersion = event.version, hardwareRev = event.hardware)
                }
            }

            is TelemetryEvent.Beep -> {
                val enabled = _uiState.value.dmm.buzzerEnabled
                buzzer.setActive(enabled && event.active)
                _uiState.update { it.copy(dmm = it.dmm.copy(beepActive = event.active)) }
            }

            is TelemetryEvent.DmmState -> {
                _uiState.update { state ->
                    val relChanged = state.dmm.relEnabled != event.relEnabled
                    state.copy(
                        dmm = state.dmm.copy(
                            hold = event.hold,
                            relEnabled = event.relEnabled,
                            relBaseline = if (event.relEnabled) event.relBaseline else 0.0,
                            minVal = if (relChanged) null else state.dmm.minVal,
                            maxVal = if (relChanged) null else state.dmm.maxVal,
                            avgVal = if (relChanged) null else state.dmm.avgVal,
                            sampleCount = if (relChanged) 0 else state.dmm.sampleCount,
                            sumVal = if (relChanged) 0.0 else state.dmm.sumVal,
                            trend = if (relChanged) emptyList() else state.dmm.trend,
                        )
                    )
                }
            }

            is TelemetryEvent.DmmReading -> {
                if (_uiState.value.dmm.activeFunction != event.activeFunction) {
                    buzzer.stop()
                }
                _uiState.update { state ->
                    val modeChanged = event.activeFunction != state.dmm.activeFunction
                    if (state.dmm.hold && !modeChanged) {
                        return@update if (targetTab != null && targetTab != state.selectedTab) {
                            state.copy(selectedTab = targetTab)
                        } else {
                            state
                        }
                    }

                    val relEnabled = if (modeChanged) false else state.dmm.relEnabled
                    val relBaseline = if (modeChanged) 0.0 else state.dmm.relBaseline
                    val baseMin = if (modeChanged) null else state.dmm.minVal
                    val baseMax = if (modeChanged) null else state.dmm.maxVal
                    val baseCount = if (modeChanged) 0 else state.dmm.sampleCount
                    val baseSum = if (modeChanged) 0.0 else state.dmm.sumVal
                    val baseTrend = if (modeChanged) emptyList() else state.dmm.trend

                    val num = event.numericValue
                    val displayValue = if (relEnabled && num != null) {
                        String.format(Locale.US, "%.3f", num - relBaseline)
                    } else {
                        event.valueText
                    }
                    val nextCount = if (num != null) baseCount + 1 else baseCount
                    val nextSum = if (num != null) baseSum + num else baseSum
                    val nextMin = when {
                        num == null -> baseMin
                        baseMin == null -> num
                        else -> minOf(baseMin, num)
                    }
                    val nextMax = when {
                        num == null -> baseMax
                        baseMax == null -> num
                        else -> maxOf(baseMax, num)
                    }
                    val nextTrend = if (num != null) {
                        (baseTrend + num).takeLast(180)
                    } else {
                        baseTrend
                    }

                    state.copy(
                        selectedTab = targetTab ?: state.selectedTab,
                        dmm = state.dmm.copy(
                            activeFunction = event.activeFunction,
                            valueText = displayValue,
                            unitText = event.unitText,
                            subtypeText = event.subtypeText,
                            statusText = event.status,
                            hold = if (modeChanged) false else state.dmm.hold,
                            relEnabled = relEnabled,
                            relBaseline = relBaseline,
                            beepActive = if (modeChanged) false else state.dmm.beepActive,
                            minVal = nextMin,
                            maxVal = nextMax,
                            avgVal = if (nextCount > 0) nextSum / nextCount else null,
                            sampleCount = nextCount,
                            sumVal = nextSum,
                            trend = nextTrend,
                        )
                    )
                }
            }

            is TelemetryEvent.ScopeMeta -> {
                _uiState.update { state ->
                    state.copy(
                        selectedTab = targetTab ?: state.selectedTab,
                        scope = state.scope.copy(
                            timebase = event.timebase,
                            ch1Vdiv = event.ch1Vdiv,
                            ch2Vdiv = event.ch2Vdiv,
                            ch1Freq = event.ch1Freq,
                            ch1Vpp = event.ch1Vpp,
                            ch2Freq = event.ch2Freq,
                            ch2Vpp = event.ch2Vpp,
                            running = event.running,
                            ch1Enabled = event.ch1Enabled,
                            ch2Enabled = event.ch2Enabled,
                        )
                    )
                }
            }

            is TelemetryEvent.ScopeWave -> {
                val list = event.samples.toList()
                _uiState.update { state ->
                    state.copy(
                        selectedTab = targetTab ?: state.selectedTab,
                        scope = if (event.channel == 1) {
                            state.scope.copy(ch1Wave = list)
                        } else {
                            state.scope.copy(ch2Wave = list)
                        }
                    )
                }
            }

            is TelemetryEvent.GeneratorState -> {
                _uiState.update { state ->
                    state.copy(
                        generator = state.generator.copy(
                            running = event.running,
                            frequencyHz = event.frequencyHz,
                            wave = event.wave,
                            amplitudeV = event.amplitudeV,
                        )
                    )
                }
            }

            is TelemetryEvent.GeneratorDuty -> {
                _uiState.update { state ->
                    state.copy(
                        generator = state.generator.copy(dutyPercent = event.dutyPercent)
                    )
                }
            }

            is TelemetryEvent.ScopeState -> {
                _uiState.update { state ->
                    state.copy(
                        scope = state.scope.copy(
                            running = event.running,
                            ch1Enabled = event.ch1Enabled,
                            ch2Enabled = event.ch2Enabled,
                            showCh1 = event.ch1Enabled,
                            showCh2 = event.ch2Enabled,
                            ch1Dc = event.ch1Dc,
                            ch2Dc = event.ch2Dc,
                            triggerMode = event.triggerMode,
                            triggerSource = event.triggerSource,
                            triggerEdge = event.triggerEdge,
                            triggerLevel = event.triggerLevel,
                        )
                    )
                }
            }

            is TelemetryEvent.GeneratorMod -> {
                _uiState.update { state ->
                    state.copy(
                        generator = state.generator.copy(
                            sweepMode = event.sweepMode,
                            sweepMs = event.sweepMs,
                            sweepStartHz = event.startHz,
                            sweepStopHz = event.stopHz,
                            fmMode = event.fmMode,
                            fmWave = event.fmWave,
                            fmHz = event.fmHz,
                        )
                    )
                }
            }
        }
    }

    override fun onCleared() {
        buzzer.stop()
        usbClient.unregister()
        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
            thermalPrinter.disconnect()
        }
        super.onCleared()
    }

    companion object {
        private const val PREFS_NAME = "fnirsi_2c23t_prefs"
        private const val KEY_APP_LANG = "app_lang"
        private const val KEY_PRINTER_ADDR = "bt_printer_addr"
        private const val KEY_PRINTER_DENSITY = "bt_printer_density"
        private const val KEY_PRINTER_WIDTH = "bt_printer_width"
    }
}
