package com.neodeck.fnirsi2c23t.updater

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

data class UpdateInfo(
    val tagName: String,
    val version: String,
    val apkName: String,
    val downloadUrl: String,
    val sizeBytes: Long,
)

object AppUpdater {
    private const val LATEST_RELEASE_URL =
        "https://api.github.com/repos/Daddelgreis74/Open2C23T-Oscilloscope/releases/latest"

    private val ALLOWED_HOSTS = setOf(
        "github.com",
        "api.github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com",
    )

    fun compareSemver(a: String, b: String): Int {
        val pa = normalizeVersionParts(a)
        val pb = normalizeVersionParts(b)
        val len = maxOf(pa.size, pb.size)
        for (i in 0 until len) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    private fun normalizeVersionParts(raw: String): List<Int> {
        val cleaned = raw.trim().removePrefix("v").removePrefix("V").substringBefore('-')
        if (cleaned.isEmpty()) return emptyList()
        return cleaned.split('.').map { it.toIntOrNull() ?: 0 }
    }

    fun isAllowedDownloadUrl(url: String): Boolean {
        return try {
            val parsed = URL(url)
            parsed.protocol.equals("https", ignoreCase = true) &&
                ALLOWED_HOSTS.contains(parsed.host.lowercase())
        } catch (_: Exception) {
            false
        }
    }

    fun parseLatestRelease(json: String): UpdateInfo? {
        val root = JSONObject(json)
        val tag = root.optString("tag_name", "").trim()
        if (tag.isEmpty()) return null
        val version = tag.removePrefix("v").removePrefix("V")
        val assets = root.optJSONArray("assets") ?: return null

        var fallbackApk: UpdateInfo? = null
        for (i in 0 until assets.length()) {
            val item = assets.optJSONObject(i) ?: continue
            val name = item.optString("name", "").trim()
            val url = item.optString("browser_download_url", "").trim()
            val size = item.optLong("size", 0L)
            if (!name.endsWith(".apk", ignoreCase = true) || !isAllowedDownloadUrl(url)) continue

            val info = UpdateInfo(
                tagName = tag,
                version = version,
                apkName = name,
                downloadUrl = url,
                sizeBytes = size,
            )
            if (name.startsWith("Open2C23T-Oscilloscope-Android", ignoreCase = true) ||
                name.startsWith("FNIRSI-2C23T-Studio-Android", ignoreCase = true)
            ) {
                return info
            }
            if (fallbackApk == null) {
                fallbackApk = info
            }
        }
        return fallbackApk
    }

    suspend fun checkForUpdate(currentVersion: String): Result<UpdateInfo?> = withContext(Dispatchers.IO) {
        runCatching {
            val conn = (URL(LATEST_RELEASE_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 10_000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "Open2C23T-Oscilloscope-Android/$currentVersion")
            }
            try {
                val code = conn.responseCode
                if (code !in 200..299) {
                    throw IllegalStateException("GitHub API HTTP $code")
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val latest = parseLatestRelease(body) ?: return@runCatching null
                if (compareSemver(latest.version, currentVersion) > 0) latest else null
            } finally {
                conn.disconnect()
            }
        }
    }

    suspend fun downloadApk(
        context: Context,
        info: UpdateInfo,
        onProgress: (Int) -> Unit,
    ): Result<File> = withContext(Dispatchers.IO) {
        runCatching {
            var currentUrl = info.downloadUrl
            if (!isAllowedDownloadUrl(currentUrl)) {
                throw SecurityException("Disallowed update URL: $currentUrl")
            }

            var conn: HttpURLConnection? = null
            try {
                for (redirectCount in 0..5) {
                    val nextConn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        setRequestProperty("User-Agent", "Open2C23T-Oscilloscope-Android")
                    }
                    val code = nextConn.responseCode
                    if (code in 300..399) {
                        val location = nextConn.getHeaderField("Location").orEmpty()
                        nextConn.disconnect()
                        if (!isAllowedDownloadUrl(location)) {
                            throw SecurityException("Disallowed redirect URL: $location")
                        }
                        currentUrl = location
                        continue
                    }
                    if (code !in 200..299) {
                        nextConn.disconnect()
                        throw IllegalStateException("Download HTTP $code")
                    }
                    conn = nextConn
                    break
                }

                val activeConn = conn ?: throw IllegalStateException("Too many redirects")
                val total = activeConn.contentLengthLong.takeIf { it > 0 } ?: info.sizeBytes
                val updateDir = File(context.cacheDir, "updates").apply { mkdirs() }
                val targetFile = File(updateDir, "update.apk")
                if (targetFile.exists()) targetFile.delete()

                activeConn.inputStream.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        var downloaded = 0L
                        var lastPct = -1
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            output.write(buf, 0, read)
                            downloaded += read
                            if (total > 0) {
                                val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    onProgress(pct)
                                }
                            }
                        }
                    }
                }
                onProgress(100)
                targetFile
            } finally {
                conn?.disconnect()
            }
        }
    }

    fun installApk(context: Context, apkFile: File): Boolean {
        if (!context.packageManager.canRequestPackageInstalls()) {
            val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            return false
        }

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile,
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
        return true
    }
}
