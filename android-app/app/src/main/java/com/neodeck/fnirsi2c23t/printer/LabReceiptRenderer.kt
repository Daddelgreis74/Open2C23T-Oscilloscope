package com.neodeck.fnirsi2c23t.printer

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import com.neodeck.fnirsi2c23t.viewmodel.DmmUiState
import com.neodeck.fnirsi2c23t.viewmodel.ScopeUiState
import java.util.Locale
import kotlin.math.PI
import kotlin.math.roundToInt
import kotlin.math.sin

object LabReceiptRenderer {
    private const val BASE_WIDTH = 384f
    private const val COUNTS_PER_DIV = 20000f / 754f

    fun renderTestReceipt(
        widthPx: Int = 384,
        timestamp: String,
    ): Bitmap {
        val scale = widthPx / BASE_WIDTH
        val heightPx = (210f * scale).roundToInt().coerceAtLeast(100)
        val bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(scale, scale)
        c.drawColor(Color.WHITE)

        val border = Paint().apply {
            color = Color.BLACK
            strokeWidth = 2f
            style = Paint.Style.STROKE
        }
        val title = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 20f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val sub = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 14f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL)
        }

        c.drawRect(8f, 8f, BASE_WIDTH - 8f, 202f, border)
        c.drawText("OPEN2C23T TEST PRINT", BASE_WIDTH / 2f, 48f, title)
        c.drawText("ESC/POS OK • $widthPx dots", BASE_WIDTH / 2f, 78f, sub)
        c.drawText(timestamp, BASE_WIDTH / 2f, 102f, sub)

        val path = Path()
        for (x in 28..(BASE_WIDTH.toInt() - 28)) {
            val t = ((x - 28).toDouble() / (BASE_WIDTH - 56)) * PI * 4.0
            val py = (148.0 - sin(t) * 24.0).toFloat()
            if (x == 28) path.moveTo(x.toFloat(), py) else path.lineTo(x.toFloat(), py)
        }
        c.drawPath(path, border)
        sub.textSize = 12f
        c.drawText("Universal ESC/POS Ready", BASE_WIDTH / 2f, 188f, sub)
        return bmp
    }

    fun renderScopeReceipt(
        scope: ScopeUiState,
        firmwareVersion: String,
        hardwareRev: String,
        timestamp: String,
        widthPx: Int = 384,
    ): Bitmap {
        val scale = widthPx / BASE_WIDTH
        val heightPx = (470f * scale).roundToInt().coerceAtLeast(200)
        val bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(scale, scale)
        c.drawColor(Color.WHITE)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 18f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 13f
            typeface = Typeface.MONOSPACE
        }
        val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 14f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val linePaint = Paint().apply {
            color = Color.BLACK
            strokeWidth = 2f
            style = Paint.Style.STROKE
        }

        var y = 24f
        c.drawText("OPEN2C23T LAB REPORT", 12f, y, titlePaint)
        y += 18f
        c.drawText("OSCILLOSCOPE  $timestamp", 12f, y, subPaint)
        y += 8f
        c.drawLine(12f, y, BASE_WIDTH - 12f, y, linePaint)
        y += 10f

        val gx = 12f
        val gy = y
        val gw = BASE_WIDTH - 24f
        val gh = 240f
        c.drawRect(gx, gy, gx + gw, gy + gh, linePaint)

        val gridPaint = Paint().apply {
            color = Color.BLACK
            strokeWidth = 1f
            pathEffect = DashPathEffect(floatArrayOf(2f, 4f), 0f)
        }
        val axisPaint = Paint().apply {
            color = Color.BLACK
            strokeWidth = 1.5f
            pathEffect = DashPathEffect(floatArrayOf(4f, 4f), 0f)
        }
        val divX = gw / 12f
        val divY = gh / 8f
        for (i in 1 until 12) {
            val x = gx + i * divX
            c.drawLine(x, gy, x, gy + gh, if (i == 6) axisPaint else gridPaint)
        }
        for (j in 1 until 8) {
            val yy = gy + j * divY
            c.drawLine(gx, yy, gx + gw, yy, if (j == 4) axisPaint else gridPaint)
        }

        c.save()
        c.clipRect(gx + 1f, gy + 1f, gx + gw - 1f, gy + gh - 1f)
        if (scope.showCh1 && scope.ch1Wave.size > 1) {
            drawScopeTrace(
                c = c,
                wave = scope.ch1Wave,
                gx = gx,
                gy = gy,
                gw = gw,
                gh = gh,
                divY = divY,
                offsetDiv = scope.ch1OffsetDiv,
                dashed = false,
                strokeWidth = 3f,
            )
        }
        if (scope.showCh2 && scope.ch2Wave.size > 1) {
            drawScopeTrace(
                c = c,
                wave = scope.ch2Wave,
                gx = gx,
                gy = gy,
                gw = gw,
                gh = gh,
                divY = divY,
                offsetDiv = scope.ch2OffsetDiv,
                dashed = true,
                strokeWidth = 2.5f,
            )
        }
        c.restore()

        y = gy + gh + 22f
        val stateLabel = if (scope.running) "RUN" else "HOLD"
        c.drawText("TB: ${scope.timebase}   STATE: $stateLabel", 12f, y, boldPaint)
        y += 20f

        val ch1Coup = if (scope.ch1Dc) "DC" else "AC"
        val ch2Coup = if (scope.ch2Dc) "DC" else "AC"
        c.drawText("CH1 (solid):  ${scope.ch1Vdiv} $ch1Coup", 12f, y, boldPaint)
        y += 18f
        c.drawText("  Freq: ${scope.ch1Freq}   Vpp: ${scope.ch1Vpp}", 12f, y, subPaint)
        y += 20f

        c.drawText("CH2 (dashed): ${scope.ch2Vdiv} $ch2Coup", 12f, y, boldPaint)
        y += 18f
        c.drawText("  Freq: ${scope.ch2Freq}   Vpp: ${scope.ch2Vpp}", 12f, y, subPaint)
        y += 20f

        val trigMode = when (scope.triggerMode) {
            1 -> "NORM"
            2 -> "SNGL"
            3 -> "FREE"
            else -> "AUTO"
        }
        val trigEdge = if (scope.triggerEdge == 0) "RISE" else "FALL"
        c.drawText("TRIG: $trigMode CH${scope.triggerSource} $trigEdge", 12f, y, subPaint)
        y += 14f
        c.drawLine(12f, y, BASE_WIDTH - 12f, y, linePaint)
        y += 18f
        val fw = listOf(firmwareVersion, hardwareRev).filter { it.isNotBlank() }.joinToString(" ").ifBlank { "2C23T" }
        c.drawText("FNIRSI 2C23T • FW $fw", 12f, y, subPaint)

        return bmp
    }

    private fun drawScopeTrace(
        c: Canvas,
        wave: List<Int>,
        gx: Float,
        gy: Float,
        gw: Float,
        gh: Float,
        divY: Float,
        offsetDiv: Float,
        dashed: Boolean,
        strokeWidth: Float,
    ) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            this.strokeWidth = strokeWidth
            style = Paint.Style.STROKE
            if (dashed) {
                pathEffect = DashPathEffect(floatArrayOf(8f, 5f), 0f)
            }
        }
        val path = Path()
        val centerY = gy + (gh / 2f) - offsetDiv * divY
        val n = wave.size
        for (i in 0 until n) {
            val x = gx + (i.toFloat() / (n - 1)) * gw
            val delta = wave[i] - 128
            val py = centerY - (delta / COUNTS_PER_DIV) * divY
            if (i == 0) path.moveTo(x, py) else path.lineTo(x, py)
        }
        c.drawPath(path, paint)
    }

    fun renderDmmReceipt(
        dmm: DmmUiState,
        modeLabel: String,
        firmwareVersion: String,
        hardwareRev: String,
        timestamp: String,
        widthPx: Int = 384,
    ): Bitmap {
        val hasTrend = dmm.trend.size >= 2
        val baseH = if (hasTrend) 420f else 280f
        val scale = widthPx / BASE_WIDTH
        val heightPx = (baseH * scale).roundToInt().coerceAtLeast(150)
        val bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(scale, scale)
        c.drawColor(Color.WHITE)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 18f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 13f
            typeface = Typeface.MONOSPACE
        }
        val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 15f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val bigPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 42f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val linePaint = Paint().apply {
            color = Color.BLACK
            strokeWidth = 2f
            style = Paint.Style.STROKE
        }

        var y = 24f
        c.drawText("OPEN2C23T LAB REPORT", 12f, y, titlePaint)
        y += 18f
        c.drawText("MULTIMETER   $timestamp", 12f, y, subPaint)
        y += 8f
        c.drawLine(12f, y, BASE_WIDTH - 12f, y, linePaint)
        y += 22f

        val flags = buildList {
            add(if (dmm.autoRange) "AUTO" else "MAN")
            if (dmm.hold) add("HOLD")
            if (dmm.relEnabled) add("REL")
        }.joinToString(" • ")
        c.drawText("MODE: $modeLabel", 12f, y, boldPaint)
        y += 18f
        c.drawText("FLAG: $flags   STATUS: ${dmm.statusText}", 12f, y, subPaint)
        y += 50f

        val reading = "${dmm.valueText} ${dmm.unitText}".trim()
        c.drawText(reading, BASE_WIDTH / 2f, y, bigPaint)
        y += 22f
        c.drawLine(12f, y, BASE_WIDTH - 12f, y, linePaint)
        y += 22f

        val unit = dmm.unitText
        val minTxt = dmm.minVal?.let { String.format(Locale.US, "%.3f %s", it, unit).trim() } ?: "--"
        val maxTxt = dmm.maxVal?.let { String.format(Locale.US, "%.3f %s", it, unit).trim() } ?: "--"
        val avgTxt = dmm.avgVal?.let { String.format(Locale.US, "%.3f %s", it, unit).trim() } ?: "--"

        c.drawText("MIN: $minTxt", 12f, y, boldPaint)
        y += 18f
        c.drawText("MAX: $maxTxt", 12f, y, boldPaint)
        y += 18f
        c.drawText("AVG: $avgTxt  (N=${dmm.sampleCount})", 12f, y, subPaint)
        y += 14f

        if (hasTrend) {
            val gx = 12f
            val gy = y
            val gw = BASE_WIDTH - 24f
            val gh = 120f
            c.drawRect(gx, gy, gx + gw, gy + gh, linePaint)

            val minV = dmm.trend.minOrNull() ?: 0.0
            val maxV = dmm.trend.maxOrNull() ?: 1.0
            val span = (maxV - minV).takeIf { it > 1e-9 } ?: 1.0
            val path = Path()
            val n = dmm.trend.size
            for (i in 0 until n) {
                val x = gx + 4f + (i.toFloat() / (n - 1)) * (gw - 8f)
                val norm = ((dmm.trend[i] - minV) / span).toFloat().coerceIn(0f, 1f)
                val py = gy + gh - 6f - norm * (gh - 12f)
                if (i == 0) path.moveTo(x, py) else path.lineTo(x, py)
            }
            val tracePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.BLACK
                strokeWidth = 3f
                style = Paint.Style.STROKE
            }
            c.drawPath(path, tracePaint)
            y = gy + gh + 16f
        } else {
            y += 6f
        }

        c.drawLine(12f, y, BASE_WIDTH - 12f, y, linePaint)
        y += 18f
        val fw = listOf(firmwareVersion, hardwareRev).filter { it.isNotBlank() }.joinToString(" ").ifBlank { "2C23T" }
        c.drawText("FNIRSI 2C23T • FW $fw", 12f, y, subPaint)

        return bmp
    }
}
