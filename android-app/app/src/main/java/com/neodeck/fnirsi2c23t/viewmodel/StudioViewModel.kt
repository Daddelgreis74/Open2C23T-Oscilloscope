package com.neodeck.fnirsi2c23t.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.neodeck.fnirsi2c23t.BuildConfig
import com.neodeck.fnirsi2c23t.audio.ContinuityBuzzer
import com.neodeck.fnirsi2c23t.bluetooth.BluetoothBridgeServer
import com.neodeck.fnirsi2c23t.bluetooth.BluetoothBridgeState
import com.neodeck.fnirsi2c23t.i18n.AppLanguage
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
import java.util.Locale

data class DmmUiState(
    val activeFunction: DmmFunction = DmmFunction.AUTO,
    val valueText: String = "----",
    val unitText: String = "",
    val subtypeText: String = "AUTO",
    val statusText: String = "WAIT",
    val hold: Boolean = false,
    val relEnabled: Boolean = false,
    val relBaseline: Double = 0.0,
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
)

data class GeneratorUiState(
    val running: Boolean = false,
    val frequencyHz: Int = 1000,
    val wave: GeneratorWave = GeneratorWave.SINE,
    val amplitudeV: Float = 3.0f,
    val dutyPercent: Int = 50,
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
    val btBridge: BluetoothBridgeState = BluetoothBridgeState.Off,
    val showBtEnablePrompt: Boolean = false,
    val requestBtPermission: Boolean = false,
)

class StudioViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val _uiState = MutableStateFlow(
        StudioUiState(language = AppLanguage.resolve(prefs.getString(KEY_APP_LANG, null)))
    )
    val uiState: StateFlow<StudioUiState> = _uiState.asStateFlow()

    private val buzzer = ContinuityBuzzer()
    private val usbClient = UsbSerialClient(
        context = application.applicationContext,
        onStateChanged = { connState ->
            if (connState !is UsbConnectionState.Connected) {
                buzzer.stop()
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

    private val btBridgeServer = BluetoothBridgeServer(
        context = application.applicationContext,
        onStateChanged = { btState ->
            _uiState.update { state ->
                state.copy(
                    btBridge = btState,
                    showBtEnablePrompt = btState is BluetoothBridgeState.BluetoothDisabled,
                    requestBtPermission = btState is BluetoothBridgeState.MissingPermission,
                )
            }
        },
        onCommandFromPc = { cmd ->
            usbClient.sendCommand(cmd)
        },
    )

    init {
        usbClient.register()
        btBridgeServer.register()
        usbClient.connectBestDevice()
        checkForUpdate(silent = true)
    }

    fun toggleBtBridge() {
        when (_uiState.value.btBridge) {
            is BluetoothBridgeState.WaitingForPc,
            is BluetoothBridgeState.Connected -> btBridgeServer.stop()
            else -> btBridgeServer.start()
        }
    }

    fun startBtBridgeAfterEnable() {
        _uiState.update { it.copy(showBtEnablePrompt = false, requestBtPermission = false) }
        btBridgeServer.start()
    }

    fun dismissBtEnablePrompt() {
        _uiState.update { it.copy(showBtEnablePrompt = false) }
    }

    fun consumeBtPermissionRequest() {
        _uiState.update { it.copy(requestBtPermission = false) }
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

    fun connectUsb() {
        usbClient.connectBestDevice()
    }

    fun disconnectUsb() {
        usbClient.disconnect()
    }

    fun selectTab(tab: InstrumentTab) {
        _uiState.update { it.copy(selectedTab = tab) }
        usbClient.sendCommand("MODE:${tab.wireMode}")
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
                    unitText = fn.defaultUnit,
                    subtypeText = fn.defaultSubtype,
                    minVal = null,
                    maxVal = null,
                    avgVal = null,
                    sampleCount = 0,
                    sumVal = 0.0,
                    trend = emptyList(),
                    relEnabled = false,
                    beepActive = false,
                )
            )
        }
        usbClient.sendCommand(fn.wireCommand)
    }

    fun toggleHold() {
        _uiState.update { it.copy(dmm = it.dmm.copy(hold = !it.dmm.hold)) }
    }

    fun toggleRel() {
        _uiState.update { state ->
            val current = state.dmm.valueText.replace(',', '.').toDoubleOrNull() ?: 0.0
            val nextRel = !state.dmm.relEnabled
            state.copy(
                dmm = state.dmm.copy(
                    relEnabled = nextRel,
                    relBaseline = if (nextRel) current else 0.0,
                )
            )
        }
    }

    fun toggleBuzzer() {
        _uiState.update { state ->
            val next = !state.dmm.buzzerEnabled
            if (!next) buzzer.stop()
            state.copy(dmm = state.dmm.copy(buzzerEnabled = next))
        }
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
        _uiState.update { it.copy(scope = it.scope.copy(showCh1 = show)) }
    }

    fun setScopeShowCh2(show: Boolean) {
        _uiState.update { it.copy(scope = it.scope.copy(showCh2 = show)) }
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
        usbClient.sendCommand("GEN:WAVE:${wave.wireName}")
    }

    fun setGeneratorFrequency(freqHz: Int) {
        val clamped = freqHz.coerceIn(1, 2_000_000)
        _uiState.update { it.copy(generator = it.generator.copy(frequencyHz = clamped)) }
        usbClient.sendCommand("GEN:FREQ:$clamped")
    }

    fun setGeneratorAmplitude(volts: Float) {
        val clamped = volts.coerceIn(0.1f, 3.3f)
        val mv = (clamped * 1000f).toInt()
        _uiState.update { it.copy(generator = it.generator.copy(amplitudeV = clamped)) }
        usbClient.sendCommand("GEN:AMP:$mv")
    }

    fun setGeneratorDuty(dutyPct: Int) {
        val clamped = dutyPct.coerceIn(1, 99)
        _uiState.update { it.copy(generator = it.generator.copy(dutyPercent = clamped)) }
        usbClient.sendCommand("GEN:DUTY:$clamped")
    }

    private fun handleTelemetryLine(line: String) {
        btBridgeServer.forwardTelemetryLine(line)
        when (val event = OpenScopeProtocol.parseLine(line) ?: return) {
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

            is TelemetryEvent.DmmReading -> {
                _uiState.update { state ->
                    if (state.dmm.hold) return@update state
                    val num = event.numericValue
                    val displayValue = if (state.dmm.relEnabled && num != null) {
                        String.format(Locale.US, "%.3f", num - state.dmm.relBaseline)
                    } else {
                        event.valueText
                    }
                    val nextCount = if (num != null) state.dmm.sampleCount + 1 else state.dmm.sampleCount
                    val nextSum = if (num != null) state.dmm.sumVal + num else state.dmm.sumVal
                    val nextMin = when {
                        num == null -> state.dmm.minVal
                        state.dmm.minVal == null -> num
                        else -> minOf(state.dmm.minVal, num)
                    }
                    val nextMax = when {
                        num == null -> state.dmm.maxVal
                        state.dmm.maxVal == null -> num
                        else -> maxOf(state.dmm.maxVal, num)
                    }
                    val nextTrend = if (num != null) {
                        (state.dmm.trend + num).takeLast(180)
                    } else {
                        state.dmm.trend
                    }

                    state.copy(
                        dmm = state.dmm.copy(
                            activeFunction = event.activeFunction,
                            valueText = displayValue,
                            unitText = event.unitText,
                            subtypeText = event.subtypeText,
                            statusText = event.status,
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
        }
    }

    override fun onCleared() {
        buzzer.stop()
        btBridgeServer.unregister()
        usbClient.unregister()
        super.onCleared()
    }

    companion object {
        private const val PREFS_NAME = "fnirsi_2c23t_prefs"
        private const val KEY_APP_LANG = "app_lang"
    }
}
