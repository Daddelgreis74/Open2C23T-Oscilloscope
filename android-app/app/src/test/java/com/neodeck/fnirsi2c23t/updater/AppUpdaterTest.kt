package com.neodeck.fnirsi2c23t.updater

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdaterTest {
    @Test
    fun comparesSemverCorrectly() {
        assertTrue(AppUpdater.compareSemver("1.4.0", "1.3.5") > 0)
        assertTrue(AppUpdater.compareSemver("v1.3.6", "1.3.5") > 0)
        assertEquals(0, AppUpdater.compareSemver("v1.3.5", "1.3.5"))
        assertTrue(AppUpdater.compareSemver("1.3.4", "1.3.5") < 0)
    }

    @Test
    fun validatesDownloadUrls() {
        assertTrue(
            AppUpdater.isAllowedDownloadUrl(
                "https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.0/FNIRSI-2C23T-Studio-Android-1.4.0.apk"
            )
        )
        assertTrue(
            AppUpdater.isAllowedDownloadUrl(
                "https://objects.githubusercontent.com/github-production-release-asset/1234/app.apk"
            )
        )
        assertFalse(AppUpdater.isAllowedDownloadUrl("http://github.com/evil.apk"))
        assertFalse(AppUpdater.isAllowedDownloadUrl("https://evil.example.com/app.apk"))
    }

    @Test
    fun parsesLatestReleaseApkAsset() {
        val sampleJson = """
            {
              "tag_name": "v1.4.0",
              "assets": [
                {
                  "name": "F2C23T-v1.4.0-HW4.0-08007000.bin",
                  "size": 190000,
                  "browser_download_url": "https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.0/F2C23T-v1.4.0-HW4.0-08007000.bin"
                },
                {
                  "name": "FNIRSI-2C23T-Studio-Android-1.4.0.apk",
                  "size": 10200000,
                  "browser_download_url": "https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.0/FNIRSI-2C23T-Studio-Android-1.4.0.apk"
                }
              ]
            }
        """.trimIndent()

        val info = AppUpdater.parseLatestRelease(sampleJson)
        assertNotNull(info)
        assertEquals("v1.4.0", info!!.tagName)
        assertEquals("1.4.0", info.version)
        assertEquals("FNIRSI-2C23T-Studio-Android-1.4.0.apk", info.apkName)
        assertEquals(10200000L, info.sizeBytes)

        val noApkJson = """{ "tag_name": "v1.3.5", "assets": [] }"""
        assertNull(AppUpdater.parseLatestRelease(noApkJson))
    }
}
