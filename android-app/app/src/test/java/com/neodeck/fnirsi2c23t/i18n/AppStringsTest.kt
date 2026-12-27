package com.neodeck.fnirsi2c23t.i18n

import com.neodeck.fnirsi2c23t.protocol.DmmFunction
import com.neodeck.fnirsi2c23t.protocol.GeneratorWave
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AppStringsTest {
    @Test
    fun resolvesSystemAndSavedLanguage() {
        assertEquals(AppLanguage.DE, AppLanguage.resolve(null, "de"))
        assertEquals(AppLanguage.FR, AppLanguage.resolve(null, "fr"))
        assertEquals(AppLanguage.UK, AppLanguage.resolve(null, "uk"))
        assertEquals(AppLanguage.RU, AppLanguage.resolve(null, "ru"))
        assertEquals(AppLanguage.EN, AppLanguage.resolve(null, "es"))
        assertEquals(AppLanguage.EN, AppLanguage.resolve("en", "de"))
        assertEquals(AppLanguage.FR, AppLanguage.resolve("fr", "de"))
        assertEquals(AppLanguage.UK, AppLanguage.resolve("uk", "de"))
        assertEquals(AppLanguage.RU, AppLanguage.resolve("ru", "de"))
    }

    @Test
    fun everyLanguageCoversAllDmmFunctionsAndWaves() {
        for (lang in AppLanguage.entries) {
            val s = AppStringsProvider.forLanguage(lang)
            assertTrue(s.usbConnect.isNotBlank())
            assertTrue(s.scopeWaiting.isNotBlank())
            assertTrue(s.genOutputStart.isNotBlank())
            assertTrue(s.dmmRangeAuto.isNotBlank())
            assertTrue(s.dmmRangeMan.isNotBlank())
            assertTrue(s.dmmReset.isNotBlank())
            for (fn in DmmFunction.entries) {
                val label = s.dmmFunctionLabels[fn]
                assertTrue("Missing DMM label for $fn in $lang", !label.isNullOrBlank())
            }
            for (wave in GeneratorWave.entries) {
                val label = s.genWaveLabels[wave]
                assertTrue("Missing Wave label for $wave in $lang", !label.isNullOrBlank())
            }
        }
    }
}
