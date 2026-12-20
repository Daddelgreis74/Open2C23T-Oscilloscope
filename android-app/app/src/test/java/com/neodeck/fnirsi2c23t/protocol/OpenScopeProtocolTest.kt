package com.neodeck.fnirsi2c23t.protocol

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenScopeProtocolTest {
    @Test
    fun parsesModeChangesAndCommands() {
        assertEquals(TelemetryEvent.Mode(InstrumentTab.DMM), OpenScopeProtocol.parseLine("\$MODE,DMM"))
        assertEquals(TelemetryEvent.Mode(InstrumentTab.SCOPE), OpenScopeProtocol.parseLine("\$MODE,SCOPE"))
        assertEquals(TelemetryEvent.Mode(InstrumentTab.GENERATOR), OpenScopeProtocol.parseLine("\$MODE,GEN"))
        assertNull(OpenScopeProtocol.parseLine("\$MODE,UNKNOWN"))

        assertEquals(InstrumentTab.DMM to null, OpenScopeProtocol.parseModeCommand("MODE:DMM"))
        assertEquals(InstrumentTab.SCOPE to null, OpenScopeProtocol.parseModeCommand("mode:scope"))
        assertEquals(InstrumentTab.GENERATOR to null, OpenScopeProtocol.parseModeCommand("MODE:GEN"))
        assertEquals(InstrumentTab.DMM to DmmFunction.AUTO, OpenScopeProtocol.parseModeCommand("MODE:AUTO"))
        assertEquals(InstrumentTab.DMM to DmmFunction.DCV, OpenScopeProtocol.parseModeCommand("MODE:DCV"))
        assertEquals(InstrumentTab.DMM to DmmFunction.DCMA, OpenScopeProtocol.parseModeCommand("MODE:MA"))
        assertNull(OpenScopeProtocol.parseModeCommand("GEN:RUN"))
    }

    @Test
    fun resolvesTabSyncWithTrailingFrameCooldown() {
        val dmmEvent = OpenScopeProtocol.parseLine("\$DMM,AUTO,AUTO,,OK")!!
        val scopeEvent = OpenScopeProtocol.parseLine("\$SCOPE,1M,50M,50M,0,6,2749,23,1,1,1")!!
        val genEvent = OpenScopeProtocol.parseLine("\$GEN,0,1000,13,33")!!
        val dutyEvent = OpenScopeProtocol.parseLine("\$DUTY,42")!!

        // Explicit $MODE always switches regardless of state or cooldown
        assertEquals(
            InstrumentTab.SCOPE,
            OpenScopeProtocol.resolveTabSync(TelemetryEvent.Mode(InstrumentTab.SCOPE), deviceModeKnown = true, msSinceExplicitMode = 10L)
        )

        // Unknown initial mode learns tab from first DMM/Scope frame
        assertEquals(InstrumentTab.DMM, OpenScopeProtocol.resolveTabSync(dmmEvent, deviceModeKnown = false))
        assertEquals(InstrumentTab.SCOPE, OpenScopeProtocol.resolveTabSync(scopeEvent, deviceModeKnown = false))

        // Trailing DMM frame right after explicit MODE switch must not bounce tab back
        assertNull(OpenScopeProtocol.resolveTabSync(dmmEvent, deviceModeKnown = true, msSinceExplicitMode = 120L))

        // After cooldown, missed $MODE events self-heal from live telemetry
        assertEquals(InstrumentTab.DMM, OpenScopeProtocol.resolveTabSync(dmmEvent, deviceModeKnown = true, msSinceExplicitMode = 800L))
        assertEquals(InstrumentTab.SCOPE, OpenScopeProtocol.resolveTabSync(scopeEvent, deviceModeKnown = true, msSinceExplicitMode = 800L))

        // GEN telemetry never steals focus away from active screen
        assertNull(OpenScopeProtocol.resolveTabSync(genEvent, deviceModeKnown = false))
        assertNull(OpenScopeProtocol.resolveTabSync(dutyEvent, deviceModeKnown = true, msSinceExplicitMode = 5000L))
    }

    @Test
    fun parsesAutoHoldAndLiveVariants() {
        val autoHold = OpenScopeProtocol.parseLine("\$DMM,AUTO,,,HOLD") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.AUTO, autoHold.activeFunction)
        assertTrue(autoHold.isPlaceholder)
        assertEquals("----", autoHold.valueText)
        assertEquals("AUTO", autoHold.subtypeText)

        val autoReady = OpenScopeProtocol.parseLine("\$DMM,AUTO,AUTO,,OK") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.AUTO, autoReady.activeFunction)
        assertFalse(autoReady.isPlaceholder)
        assertEquals("AUTO", autoReady.valueText)
        assertEquals("", autoReady.unitText)
        assertNull(autoReady.numericValue)

        val overloadO = OpenScopeProtocol.parseLine("\$DMM,RES,O.L,MOHM,OK") as TelemetryEvent.DmmReading
        assertEquals("0.L", overloadO.valueText)
        assertEquals("MΩ", overloadO.unitText)

        val liveActive = OpenScopeProtocol.parseLine("\$DMM,LIVE,L1UE,,OK") as TelemetryEvent.DmmReading
        assertEquals(DmmFunction.LIVE, liveActive.activeFunction)
        assertEquals("LIVE", liveActive.valueText)
    }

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
        assertEquals("1.00kHz", meta.ch1Freq)
        assertEquals("3.30V", meta.ch1Vpp)
        assertTrue(meta.running)
        assertTrue(meta.ch1Enabled)
        assertFalse(meta.ch2Enabled)

        val rawMeta = OpenScopeProtocol.parseLine("\$SCOPE,1M,50M,50M,0,6,2749,23,1,1,1") as TelemetryEvent.ScopeMeta
        assertEquals("0 Hz", rawMeta.ch1Freq)
        assertEquals("0.01 Vpp", rawMeta.ch1Vpp)
        assertEquals("2.75 kHz", rawMeta.ch2Freq)
        assertEquals("0.02 Vpp", rawMeta.ch2Vpp)

        val wave = OpenScopeProtocol.parseLine("\$WAVE,1,0080FF") as TelemetryEvent.ScopeWave
        assertEquals(1, wave.channel)
        assertArrayEquals(intArrayOf(0x00, 0x80, 0xFF), wave.samples)
    }

    @Test
    fun parsesGeneratorStateAndDuty() {
        val legacyGen = OpenScopeProtocol.parseLine("\$GEN,1,10000,SQUARE,3.3") as TelemetryEvent.GeneratorState
        assertTrue(legacyGen.running)
        assertEquals(10000, legacyGen.frequencyHz)
        assertEquals(GeneratorWave.SQUARE, legacyGen.wave)
        assertEquals(3.3f, legacyGen.amplitudeV, 1e-4f)

        val numericGen = OpenScopeProtocol.parseLine("\$GEN,0,1000,13,33") as TelemetryEvent.GeneratorState
        assertFalse(numericGen.running)
        assertEquals(1000, numericGen.frequencyHz)
        assertEquals(GeneratorWave.TRIANGLE, numericGen.wave)
        assertEquals(3.3f, numericGen.amplitudeV, 1e-4f)

        val fallbackGen = OpenScopeProtocol.parseLine("\$GEN,0,1000,15,33") as TelemetryEvent.GeneratorState
        assertEquals(GeneratorWave.SINE, fallbackGen.wave)
        assertEquals(3.3f, fallbackGen.amplitudeV, 1e-4f)

        val duty = OpenScopeProtocol.parseLine("\$DUTY,42") as TelemetryEvent.GeneratorDuty
        assertEquals(42, duty.dutyPercent)
    }

    @Test
    fun parsesDmmStateAndNeverFlipsTab() {
        val holdOnly = OpenScopeProtocol.parseLine("\$DMMSTATE,1,0,") as TelemetryEvent.DmmState
        assertTrue(holdOnly.hold)
        assertFalse(holdOnly.relEnabled)
        assertEquals(0.0, holdOnly.relBaseline, 1e-6)
        assertNull(OpenScopeProtocol.resolveTabSync(holdOnly, deviceModeKnown = false))

        val relActive = OpenScopeProtocol.parseLine("\$DMMSTATE,0,1,5.070") as TelemetryEvent.DmmState
        assertFalse(relActive.hold)
        assertTrue(relActive.relEnabled)
        assertEquals(5.07, relActive.relBaseline, 1e-6)

        val bothNeg = OpenScopeProtocol.parseLine("\$DMMSTATE,1,1,-2.345") as TelemetryEvent.DmmState
        assertTrue(bothNeg.hold)
        assertTrue(bothNeg.relEnabled)
        assertEquals(-2.345, bothNeg.relBaseline, 1e-6)

        val cleared = OpenScopeProtocol.parseLine("\$DMMSTATE,0,0,") as TelemetryEvent.DmmState
        assertFalse(cleared.hold)
        assertFalse(cleared.relEnabled)
        assertEquals(0.0, cleared.relBaseline, 1e-6)

        assertNull(OpenScopeProtocol.parseLine("\$DMMSTATE,2,0,"))
        assertNull(OpenScopeProtocol.parseLine("\$DMMSTATE,1"))
    }

    @Test
    fun parsesScopeStateTelemetry() {
        val state = OpenScopeProtocol.parseLine("\$SCOPESTATE,7,4,1,1,0,1,1,2,1,1,160,1") as TelemetryEvent.ScopeState
        assertEquals(7, state.timebaseIdx)
        assertEquals(4, state.ch1VdivIdx)
        assertEquals(1, state.ch2VdivIdx)
        assertTrue(state.ch1Dc)
        assertFalse(state.ch2Dc)
        assertTrue(state.ch1Enabled)
        assertTrue(state.ch2Enabled)
        assertEquals(2, state.triggerMode)
        assertEquals(1, state.triggerSource)
        assertEquals(1, state.triggerEdge)
        assertEquals(160, state.triggerLevel)
        assertTrue(state.running)
        assertNull(OpenScopeProtocol.resolveTabSync(state, deviceModeKnown = false))

        assertNull(OpenScopeProtocol.parseLine("\$SCOPESTATE,7,4,1,1,0,1,1,2,1,1,160"))
        assertNull(OpenScopeProtocol.parseLine("\$SCOPESTATE,7,4,1,2,0,1,1,2,1,1,160,1"))
        assertNull(OpenScopeProtocol.parseLine("\$SCOPESTATE,7,4,1,1,0,1,1,4,1,1,160,1"))
        assertNull(OpenScopeProtocol.parseLine("\$SCOPESTATE,7,4,1,1,0,1,1,2,3,1,160,1"))
    }
}
