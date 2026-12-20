package com.neodeck.fnirsi2c23t.protocol

import java.util.Locale

enum class InstrumentTab(val wireMode: String) {
    DMM("DMM"),
    SCOPE("SCOPE"),
    GENERATOR("GEN"),
}

enum class DmmFunction(
    val id: String,
    val label: String,
    val wireCommand: String,
    val defaultUnit: String,
    val defaultSubtype: String,
) {
    AUTO("AUTO", "AUTO (Smart)", "MODE:AUTO", "", "AUTO"),
    DCV("DCV", "DC V", "MODE:DCV", "V", "DC"),
    ACV("ACV", "AC V", "MODE:ACV", "V", "AC TRMS"),
    RES("RES", "Ohm Ω", "MODE:RES", "Ω", "OHM"),
    CAP("CAP", "Cap F", "MODE:CAP", "µF", "CAP"),
    CONT("CONT", "Diode / Cont", "MODE:CONT", "Ω", "CONT"),
    DIODE("DIODE", "Diode V", "MODE:DIODE", "V", "DIODE"),
    DCA("DCA", "DC A", "MODE:DCA", "A", "DC"),
    ACA("ACA", "AC A", "MODE:ACA", "A", "AC TRMS"),
    DCMA("DCMA", "DC mA", "MODE:DCMA", "mA", "DC"),
    ACMA("ACMA", "AC mA", "MODE:ACMA", "mA", "AC TRMS"),
    TEMP("TEMP", "Temp °C", "MODE:TEMP", "°C", "TEMP"),
    TEMPF("TEMPF", "Temp °F", "MODE:TEMPF", "°F", "TEMP"),
    LIVE("LIVE", "LIVE Phase", "MODE:LIVE", "", "NCV"),
}

enum class GeneratorWave(val wireId: Int, val wireName: String, val label: String) {
    SINE(0, "SINE", "Sine"),
    SQUARE(1, "SQUARE", "Square"),
    TRIANGLE(13, "TRIANGLE", "Triangle"),
    FULL(4, "FULL", "Full Wave"),
    HALF(3, "HALF", "Half Wave"),
    NOISE(14, "NOISE", "Noise"),
    DC(9, "DC", "DC"),
}

sealed interface TelemetryEvent {
    data class Mode(val tab: InstrumentTab) : TelemetryEvent
    data class Version(val version: String, val hardware: String) : TelemetryEvent
    data class Beep(val active: Boolean) : TelemetryEvent
    data class DmmReading(
        val rawMode: String,
        val activeFunction: DmmFunction,
        val valueText: String,
        val unitText: String,
        val subtypeText: String,
        val status: String,
        val numericValue: Double?,
        val isPlaceholder: Boolean,
    ) : TelemetryEvent

    data class ScopeMeta(
        val timebase: String,
        val ch1Vdiv: String,
        val ch2Vdiv: String,
        val ch1Freq: String,
        val ch1Vpp: String,
        val ch2Freq: String,
        val ch2Vpp: String,
        val running: Boolean,
        val ch1Enabled: Boolean,
        val ch2Enabled: Boolean,
    ) : TelemetryEvent

    data class ScopeWave(val channel: Int, val samples: IntArray) : TelemetryEvent {
        override fun equals(other: Any?): Boolean {
            if (this === other) return true
            if (other !is ScopeWave) return false
            return channel == other.channel && samples.contentEquals(other.samples)
        }

        override fun hashCode(): Int = 31 * channel + samples.contentHashCode()
    }

    data class GeneratorState(
        val running: Boolean,
        val frequencyHz: Int,
        val wave: GeneratorWave,
        val amplitudeV: Float,
    ) : TelemetryEvent

    data class GeneratorDuty(val dutyPercent: Int) : TelemetryEvent
    data class GeneratorMod(
        val sweepMode: Int,
        val sweepMs: Int,
        val startHz: Int,
        val stopHz: Int,
        val fmMode: Int,
        val fmWave: Int,
        val fmHz: Int,
    ) : TelemetryEvent
    data class DmmState(
        val hold: Boolean,
        val relEnabled: Boolean,
        val relBaseline: Double,
    ) : TelemetryEvent

    data class ScopeState(
        val timebaseIdx: Int,
        val ch1VdivIdx: Int,
        val ch2VdivIdx: Int,
        val ch1Dc: Boolean,
        val ch2Dc: Boolean,
        val ch1Enabled: Boolean,
        val ch2Enabled: Boolean,
        val triggerMode: Int,
        val triggerSource: Int,
        val triggerEdge: Int,
        val triggerLevel: Int,
        val running: Boolean,
    ) : TelemetryEvent
}

object OpenScopeProtocol {
    const val USB_VID = 0x2E3C
    const val USB_PID = 0x5720
    const val BAUD_RATE = 115200
    const val IMPLICIT_TAB_SYNC_COOLDOWN_MS = 600L

    fun parseLine(rawLine: String): TelemetryEvent? {
        val line = rawLine.trim()
        if (!line.startsWith("$")) return null
        val parts = line.split(",")
        return when (parts.firstOrNull()?.uppercase()) {
            "\$MODE" -> parseMode(parts)
            "\$VER" -> parseVersion(parts)
            "\$BEEP" -> parseBeep(parts)
            "\$DMM" -> parseDmm(parts)
            "\$DMMSTATE" -> parseDmmState(parts)
            "\$SCOPE" -> parseScopeMeta(parts)
            "\$SCOPESTATE" -> parseScopeState(parts)
            "\$WAVE" -> parseScopeWave(parts)
            "\$GEN" -> parseGenerator(parts)
            "\$DUTY" -> parseGeneratorDuty(parts)
            "\$GENMOD" -> parseGeneratorMod(parts)
            else -> null
        }
    }

    fun resolveTabSync(
        event: TelemetryEvent,
        deviceModeKnown: Boolean,
        msSinceExplicitMode: Long = Long.MAX_VALUE,
    ): InstrumentTab? = when (event) {
        is TelemetryEvent.Mode -> event.tab
        is TelemetryEvent.DmmReading -> if (!deviceModeKnown || msSinceExplicitMode > IMPLICIT_TAB_SYNC_COOLDOWN_MS) InstrumentTab.DMM else null
        is TelemetryEvent.ScopeMeta,
        is TelemetryEvent.ScopeWave -> if (!deviceModeKnown || msSinceExplicitMode > IMPLICIT_TAB_SYNC_COOLDOWN_MS) InstrumentTab.SCOPE else null
        is TelemetryEvent.Version,
        is TelemetryEvent.Beep,
        is TelemetryEvent.DmmState,
        is TelemetryEvent.GeneratorState,
        is TelemetryEvent.GeneratorDuty,
        is TelemetryEvent.GeneratorMod,
        is TelemetryEvent.ScopeState -> null
    }

    fun parseModeCommand(rawCommand: String): Pair<InstrumentTab, DmmFunction?>? {
        val cmd = rawCommand.trim().uppercase()
        if (!cmd.startsWith("MODE:")) return null
        val suffix = cmd.removePrefix("MODE:").trim()
        return when (suffix) {
            "DMM" -> InstrumentTab.DMM to null
            "SCOPE" -> InstrumentTab.SCOPE to null
            "GEN" -> InstrumentTab.GENERATOR to null
            "MA" -> InstrumentTab.DMM to DmmFunction.DCMA
            else -> DmmFunction.entries.firstOrNull { it.id == suffix }?.let { InstrumentTab.DMM to it }
        }
    }

    private fun parseMode(parts: List<String>): TelemetryEvent.Mode? {
        if (parts.size < 2) return null
        val tab = when (parts[1].trim().uppercase()) {
            "DMM" -> InstrumentTab.DMM
            "SCOPE" -> InstrumentTab.SCOPE
            "GEN" -> InstrumentTab.GENERATOR
            else -> return null
        }
        return TelemetryEvent.Mode(tab)
    }

    private fun parseVersion(parts: List<String>): TelemetryEvent.Version? {
        if (parts.size < 2) return null
        val version = parts[1].trim()
        if (version.isEmpty()) return null
        val hw = parts.getOrNull(2)?.trim().orEmpty()
        return TelemetryEvent.Version(version = version, hardware = hw)
    }

    private fun parseBeep(parts: List<String>): TelemetryEvent.Beep? {
        if (parts.size < 2) return null
        val flag = parts[1].trim()
        return when (flag) {
            "1", "ON", "TRUE" -> TelemetryEvent.Beep(true)
            "0", "OFF", "FALSE" -> TelemetryEvent.Beep(false)
            else -> null
        }
    }

    private fun parseDmmState(parts: List<String>): TelemetryEvent.DmmState? {
        if (parts.size < 3) return null
        val hold = when (parts[1].trim()) {
            "1" -> true
            "0" -> false
            else -> return null
        }
        val rel = when (parts[2].trim()) {
            "1" -> true
            "0" -> false
            else -> return null
        }
        val baseline = if (rel) {
            val parsed = parts.getOrNull(3)?.trim()?.replace(',', '.')?.toDoubleOrNull() ?: 0.0
            if (parsed.isFinite()) parsed else 0.0
        } else {
            0.0
        }
        return TelemetryEvent.DmmState(hold = hold, relEnabled = rel, relBaseline = baseline)
    }

    private fun parseDmm(parts: List<String>): TelemetryEvent.DmmReading? {
        if (parts.size < 5) return null
        val modeTag = parts[1].trim().uppercase()
        val rawVal = parts[2].trim()
        val rawUnit = parts[3].trim().uppercase()
        val status = parts[4].trim().uppercase()

        val (fn, cleanUnit, subtype) = when (modeTag) {
            "AUTO" -> Triple(DmmFunction.AUTO, formatAutoUnit(rawVal, rawUnit), "AUTO")
            "AUTO_DCV" -> Triple(DmmFunction.AUTO, if (rawUnit == "MV") "mV" else "V", "AUTO · DC")
            "AUTO_ACV" -> Triple(DmmFunction.AUTO, if (rawUnit == "MV") "mV" else "V", "AUTO · AC")
            "DCV" -> Triple(DmmFunction.DCV, if (rawUnit == "MV") "mV" else "V", "DC")
            "ACV" -> Triple(DmmFunction.ACV, if (rawUnit == "MV") "mV" else "V", "AC TRMS")
            "RES" -> Triple(DmmFunction.RES, formatResistanceUnit(rawUnit), "OHM")
            "CAP" -> Triple(DmmFunction.CAP, formatCapUnit(rawUnit), "CAP")
            "CONT" -> Triple(DmmFunction.CONT, formatResistanceUnit(rawUnit), "CONT")
            "DIODE" -> Triple(DmmFunction.DIODE, if (rawUnit == "MV") "mV" else "V", "DIODE")
            "DCA" -> Triple(DmmFunction.DCA, "A", "DC")
            "ACA" -> Triple(DmmFunction.ACA, "A", "AC TRMS")
            "DCMA" -> Triple(DmmFunction.DCMA, if (rawUnit == "UA") "µA" else "mA", "DC")
            "ACMA" -> Triple(DmmFunction.ACMA, if (rawUnit == "UA") "µA" else "mA", "AC TRMS")
            "TEMP" -> Triple(DmmFunction.TEMP, if (rawUnit == "DEGF") "°F" else "°C", "TEMP")
            "TEMPF" -> Triple(DmmFunction.TEMPF, "°F", "TEMP")
            "LIVE" -> Triple(DmmFunction.LIVE, "", "NCV")
            else -> Triple(DmmFunction.AUTO, rawUnit, modeTag.ifEmpty { "AUTO" })
        }

        val isPlaceholder = rawVal.isEmpty() && status != "OK"
        val displayVal = when {
            isPlaceholder -> "----"
            rawVal.equals("OPEN", ignoreCase = true) ||
                rawVal.equals("0.L", ignoreCase = true) ||
                rawVal.equals("O.L", ignoreCase = true) -> "0.L"
            modeTag == "LIVE" && (rawVal.equals("L1UE", ignoreCase = true) || rawVal.equals("LIVE", ignoreCase = true)) -> "LIVE"
            modeTag == "LIVE" && rawVal.equals("IDLE", ignoreCase = true) -> "IDLE"
            else -> rawVal
        }
        val num = rawVal.replace(',', '.').toDoubleOrNull()

        return TelemetryEvent.DmmReading(
            rawMode = modeTag,
            activeFunction = fn,
            valueText = displayVal,
            unitText = if (isPlaceholder) "" else cleanUnit,
            subtypeText = subtype,
            status = status,
            numericValue = if (status == "OK") num else null,
            isPlaceholder = isPlaceholder,
        )
    }

    private fun parseScopeMeta(parts: List<String>): TelemetryEvent.ScopeMeta? {
        if (parts.size < 11) return null
        return TelemetryEvent.ScopeMeta(
            timebase = parts[1].trim(),
            ch1Vdiv = parts[2].trim(),
            ch2Vdiv = parts[3].trim(),
            ch1Freq = formatScopeFreq(parts[4].trim()),
            ch1Vpp = formatScopeVpp(parts[5].trim()),
            ch2Freq = formatScopeFreq(parts[6].trim()),
            ch2Vpp = formatScopeVpp(parts[7].trim()),
            running = parts[8].trim() == "1",
            ch1Enabled = parts[9].trim() == "1",
            ch2Enabled = parts[10].trim() == "1",
        )
    }

    private fun formatScopeFreq(raw: String): String {
        val hz = raw.toLongOrNull() ?: return raw
        return when {
            hz >= 1_000_000L -> String.format(Locale.US, "%.3f MHz", hz / 1_000_000.0)
            hz >= 1_000L -> String.format(Locale.US, "%.2f kHz", hz / 1_000.0)
            else -> "$hz Hz"
        }
    }

    private fun formatScopeVpp(raw: String): String {
        val mv = raw.toLongOrNull() ?: return raw
        return String.format(Locale.US, "%.2f Vpp", mv / 1000.0)
    }

    private fun parseScopeWave(parts: List<String>): TelemetryEvent.ScopeWave? {
        if (parts.size < 3) return null
        val ch = parts[1].trim().toIntOrNull() ?: return null
        if (ch != 1 && ch != 2) return null
        val hex = parts[2].trim()
        if (hex.length < 2 || hex.length % 2 != 0) return null
        val count = hex.length / 2
        val out = IntArray(count)
        for (i in 0 until count) {
            val hi = hexDigit(hex[i * 2])
            val lo = hexDigit(hex[i * 2 + 1])
            if (hi < 0 || lo < 0) return null
            out[i] = (hi shl 4) or lo
        }
        return TelemetryEvent.ScopeWave(channel = ch, samples = out)
    }

    private fun parseGenerator(parts: List<String>): TelemetryEvent.GeneratorState? {
        if (parts.size < 5) return null
        val running = parts[1].trim() == "1"
        val freq = parts[2].trim().toIntOrNull() ?: return null
        val waveRaw = parts[3].trim().uppercase()
        val wave = waveRaw.toIntOrNull()?.let { id ->
            GeneratorWave.entries.firstOrNull { it.wireId == id }
        } ?: GeneratorWave.entries.firstOrNull { it.wireName == waveRaw }
            ?: GeneratorWave.SINE
        val rawAmpStr = parts[4].trim()
        val parsedAmp = rawAmpStr.toFloatOrNull() ?: 3.0f
        val amp = (if (!rawAmpStr.contains('.') && parsedAmp > 3.5f) parsedAmp / 10f else parsedAmp)
            .coerceIn(0.1f, 3.3f)
        return TelemetryEvent.GeneratorState(
            running = running,
            frequencyHz = freq,
            wave = wave,
            amplitudeV = amp,
        )
    }

    private fun parseGeneratorDuty(parts: List<String>): TelemetryEvent.GeneratorDuty? {
        if (parts.size < 2) return null
        val pct = parts[1].trim().toIntOrNull()?.coerceIn(1, 99) ?: return null
        return TelemetryEvent.GeneratorDuty(pct)
    }

    private fun parseScopeState(parts: List<String>): TelemetryEvent.ScopeState? {
        if (parts.size < 13) return null
        val tb = parts[1].trim().toIntOrNull()?.takeIf { it >= 0 } ?: return null
        val v1 = parts[2].trim().toIntOrNull()?.takeIf { it >= 0 } ?: return null
        val v2 = parts[3].trim().toIntOrNull()?.takeIf { it >= 0 } ?: return null
        val c1 = parts[4].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        val c2 = parts[5].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        val e1 = parts[6].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        val e2 = parts[7].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        val trigMode = parts[8].trim().toIntOrNull()?.takeIf { it in 0..3 } ?: return null
        val trigSrc = parts[9].trim().toIntOrNull()?.takeIf { it == 1 || it == 2 } ?: return null
        val trigEdge = parts[10].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        val trigLevel = parts[11].trim().toIntOrNull()?.takeIf { it in 0..255 } ?: return null
        val running = parts[12].trim().toIntOrNull()?.takeIf { it == 0 || it == 1 } ?: return null
        return TelemetryEvent.ScopeState(
            timebaseIdx = tb,
            ch1VdivIdx = v1,
            ch2VdivIdx = v2,
            ch1Dc = c1 == 1,
            ch2Dc = c2 == 1,
            ch1Enabled = e1 == 1,
            ch2Enabled = e2 == 1,
            triggerMode = trigMode,
            triggerSource = trigSrc,
            triggerEdge = trigEdge,
            triggerLevel = trigLevel,
            running = running == 1,
        )
    }

    private fun parseGeneratorMod(parts: List<String>): TelemetryEvent.GeneratorMod? {
        if (parts.size < 8) return null
        val sweepMode = parts[1].trim().toIntOrNull()?.takeIf { it in 0..2 } ?: return null
        val sweepMs = parts[2].trim().toIntOrNull()?.takeIf { it in 1..9999 } ?: return null
        val startHz = parts[3].trim().toIntOrNull()?.takeIf { it in 1..2_000_000 } ?: return null
        val stopHz = parts[4].trim().toIntOrNull()?.takeIf { it in 1..2_000_000 } ?: return null
        val fmMode = parts[5].trim().toIntOrNull()?.takeIf { it in 0..1 } ?: return null
        val fmWave = parts[6].trim().toIntOrNull()?.takeIf { it in 0..2 } ?: return null
        val fmHz = parts[7].trim().toIntOrNull()?.takeIf { it in 1..10 } ?: return null
        return TelemetryEvent.GeneratorMod(
            sweepMode = sweepMode,
            sweepMs = sweepMs,
            startHz = startHz,
            stopHz = stopHz,
            fmMode = fmMode,
            fmWave = fmWave,
            fmHz = fmHz,
        )
    }

    private fun formatAutoUnit(rawVal: String, rawUnit: String): String {
        if (rawVal.equals("AUTO", ignoreCase = true)) return ""
        return when {
            rawUnit == "MV" -> "mV"
            rawUnit == "V" -> "V"
            rawUnit == "A" -> "A"
            rawUnit == "MA" -> "mA"
            rawUnit == "UA" -> "µA"
            rawUnit.contains("OHM") -> formatResistanceUnit(rawUnit)
            rawUnit.endsWith("F") && rawUnit != "DEGF" -> formatCapUnit(rawUnit)
            rawUnit == "DEGF" -> "°F"
            rawUnit == "DEG" || rawUnit == "DEGC" -> "°C"
            else -> rawUnit
        }
    }

    private fun formatResistanceUnit(rawUnit: String): String = when (rawUnit) {
        "KOHM" -> "kΩ"
        "MOHM" -> "MΩ"
        "OHM", "" -> "Ω"
        else -> rawUnit
    }

    private fun formatCapUnit(rawUnit: String): String = when (rawUnit) {
        "NF" -> "nF"
        "UF" -> "µF"
        "MF" -> "mF"
        "F" -> "F"
        else -> rawUnit
    }

    private fun hexDigit(c: Char): Int = when (c) {
        in '0'..'9' -> c - '0'
        in 'a'..'f' -> c - 'a' + 10
        in 'A'..'F' -> c - 'A' + 10
        else -> -1
    }
}
