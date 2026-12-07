package com.neodeck.fnirsi2c23t.protocol

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenScopeProtocolTest {
    @Test
    fun parsesVersionLine() {
        val ev = OpenScopeProtocol.parseLine("\$VER,v1.3.5,HW4.0") as TelemetryEvent.Version
        assertEquals("v1.3.5", ev.version)
        assertEquals("HW4.0", ev.hardware)
    }

    @Test
    fun parsesInstantBeepEvents() {
        assertEquals(TelemetryEvent.Beep(true), OpenScopeProtocol.parseLine("\$BEEP,1"))
        assertEquals(TelemetryEvent.Beep(false), OpenScopeProtocol.parseLine("\$BEEP,0"))
        assertNull(OpenScopeProtocol.parseLine("\$BEEP,invalid"))
    }

    @Test
    fun parsesAutoDcAndAcVoltageReadings() {
        val dc = OpenScopeProtocol.parseLine("\$DMM,AUTO_DCV,5.07,V,OK") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.AUTO, dc.activeFunction)
        assertEquals("5.07", dc.valueText)
        assertEquals("V", dc.unitText)
        assertEquals("AUTO · DC", dc.subtypeText)
        assertEquals(5.07, dc.numericValue!!, 1e-6)
        assertFalse(dc.isPlaceholder)

        val ac = OpenScopeProtocol.parseLine("\$DMM,AUTO_ACV,230.4,V,OK") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.AUTO, ac.activeFunction)
        assertEquals("230.4", ac.valueText)
        assertEquals("V", ac.unitText)
        assertEquals("AUTO · AC", ac.subtypeText)
        assertEquals(230.4, ac.numericValue!!, 1e-6)
    }

    @Test
    fun parsesResistanceOpenAndPlaceholder() {
        val open = OpenScopeProtocol.parseLine("\$DMM,RES,OPEN,MOHM,OK") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.RES, open.activeFunction)
        assertEquals("0.L", open.valueText)
        assertEquals("MΩ", open.unitText)
        assertNull(open.numericValue)

        val hold = OpenScopeProtocol.parseLine("\$DMM,DCV,,,HOLD") as TelemetryEvent.DmmReading
        assertTrue(hold.isPlaceholder)
        assertEquals("----", hold.valueText)
        assertNull(hold.numericValue)
    }

    @Test
    fun parsesScopeMetaAndHexWave() {
        val meta = OpenScopeProtocol.parseLine("\$SCOPE,500us,1.0V,2.0V,1.00kHz,3.30V,0Hz,0.00V,1,1,0") as TelemetryEvent.ScopeMeta
        assertEquals("500us", meta.timebase)
        assertEquals("1.0V", meta.ch1Vdiv)
        assertTrue(meta.running)
        assertTrue(meta.ch1Enabled)
        assertFalse(meta.ch2Enabled)

        val wave = OpenScopeProtocol.parseLine("\$WAVE,1,0080FF") as TelemetryEvent.ScopeWave
        assertEquals(1, wave.channel)
        assertArrayEquals(intArrayOf(0x00, 0x80, 0xFF), wave.samples)
    }

    @Test
    fun parsesGeneratorState() {
        val gen = OpenScopeProtocol.parseLine("\$GEN,1,10000,SQUARE,3.3") as TelemetryEvent.GeneratorState
        assertTrue(gen.running)
        assertEquals(10000, gen.frequencyHz)
        assertEquals(GeneratorWave.SQUARE, gen.wave)
        assertEquals(3.3f, gen.amplitudeV, 1e-4f)
    }
}
