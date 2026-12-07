package com.neodeck.fnirsi2c23t.protocol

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

enum class GeneratorWave(val wireName: String, val label: String) {
    SINE("SINE", "Sine"),
    SQUARE("SQUARE", "Square"),
    TRIANGLE("TRIANGLE", "Triangle"),
    FULL("FULL", "Full Wave"),
    HALF("HALF", "Half Wave"),
    NOISE("NOISE", "Noise"),
    DC("DC", "DC"),
}

sealed interface TelemetryEvent {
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
}

object OpenScopeProtocol {
    const val USB_VID = 0x2E3C
    const val USB_PID = 0x5720
    const val BAUD_RATE = 115200

    fun parseLine(rawLine: String): TelemetryEvent? {
        val line = rawLine.trim()
        if (!line.startsWith("$")) return null
        val parts = line.split(",")
        return when (parts.firstOrNull()?.uppercase()) {
            "\$VER" -> parseVersion(parts)
            "\$BEEP" -> parseBeep(parts)
            "\$DMM" -> parseDmm(parts)
            "\$SCOPE" -> parseScopeMeta(parts)
            "\$WAVE" -> parseScopeWave(parts)
            "\$GEN" -> parseGenerator(parts)
            else -> null
        }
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
            "TEMP" -> Triple(DmmFunction.TEMP, "°C", "TEMP")
            "TEMPF" -> Triple(DmmFunction.TEMPF, "°F", "TEMP")
            "LIVE" -> Triple(DmmFunction.LIVE, "", "NCV")
            else -> Triple(DmmFunction.AUTO, rawUnit, modeTag.ifEmpty { "AUTO" })
        }

        val isPlaceholder = rawVal.isEmpty() && status != "OK"
        val displayVal = when {
            isPlaceholder -> "----"
            rawVal.equals("OPEN", ignoreCase = true) || rawVal.equals("0.L", ignoreCase = true) -> "0.L"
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
            ch1Freq = parts[4].trim(),
            ch1Vpp = parts[5].trim(),
            ch2Freq = parts[6].trim(),
            ch2Vpp = parts[7].trim(),
            running = parts[8].trim() == "1",
            ch1Enabled = parts[9].trim() == "1",
            ch2Enabled = parts[10].trim() == "1",
        )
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
        val wave = GeneratorWave.entries.firstOrNull { it.wireName == waveRaw } ?: GeneratorWave.SINE
        val amp = parts[4].trim().toFloatOrNull() ?: 3.0f
        return TelemetryEvent.GeneratorState(
            running = running,
            frequencyHz = freq,
            wave = wave,
            amplitudeV = amp,
        )
    }

    private fun formatAutoUnit(rawVal: String, rawUnit: String): String {
        if (rawVal.equals("AUTO", ignoreCase = true)) return ""
        return when {
            rawUnit == "MV" -> "mV"
            rawUnit == "V" -> "V"
            rawUnit.contains("OHM") -> formatResistanceUnit(rawUnit)
            rawUnit.endsWith("F") -> formatCapUnit(rawUnit)
            rawUnit == "DEG" -> "°C"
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
