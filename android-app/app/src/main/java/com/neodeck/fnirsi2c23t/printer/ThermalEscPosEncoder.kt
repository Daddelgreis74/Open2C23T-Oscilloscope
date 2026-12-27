package com.neodeck.fnirsi2c23t.printer

import android.graphics.Bitmap
import android.graphics.Color
import java.io.ByteArrayOutputStream

object ThermalEscPosEncoder {
    val CMD_INIT = byteArrayOf(0x1B, 0x40) // ESC @
    val CMD_ALIGN_CENTER = byteArrayOf(0x1B, 0x61, 0x01)

    fun setDensity(density: Int): ByteArray {
        val densityVal = when (density) {
            0 -> 12.toByte()
            1 -> 18.toByte()
            else -> 25.toByte()
        }
        return byteArrayOf(0x1B, 0x23, 0x4E, densityVal)
    }

    fun feedPaper(lines: Int = 8): ByteArray {
        val safeCount = lines.coerceIn(1, 50)
        val stream = ByteArrayOutputStream()
        stream.write(byteArrayOf(0x1B, 0x64, safeCount.toByte()))
        repeat(safeCount) {
            stream.write(0x0A)
        }
        return stream.toByteArray()
    }

    fun encodeMonochromeMatrix(
        blackMatrix: Array<BooleanArray>,
        width: Int,
        height: Int,
        feedLines: Int = 8,
    ): ByteArray {
        val widthBytes = (width + 7) / 8
        val stream = ByteArrayOutputStream()
        stream.write(CMD_INIT)
        stream.write(CMD_ALIGN_CENTER)

        val xL = (widthBytes % 256).toByte()
        val xH = (widthBytes / 256).toByte()
        val yL = (height % 256).toByte()
        val yH = (height / 256).toByte()

        stream.write(byteArrayOf(0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH))

        val rowBuffer = ByteArray(widthBytes)
        for (y in 0 until height) {
            for (byteIdx in 0 until widthBytes) {
                val startX = byteIdx * 8
                var rowByte = 0
                for (bit in 0..7) {
                    val px = startX + bit
                    val isBlack = px < width && blackMatrix[px][y]
                    if (isBlack) {
                        rowByte = rowByte or (1 shl (7 - bit))
                    }
                }
                rowBuffer[byteIdx] = rowByte.toByte()
            }
            stream.write(rowBuffer)
        }

        if (feedLines > 0) {
            stream.write(feedPaper(feedLines))
        }
        return stream.toByteArray()
    }

    fun bitmapToEscPosRaster(
        source: Bitmap,
        targetWidth: Int = 384,
        feedLines: Int = 8,
    ): ByteArray {
        val aspect = source.height.toFloat() / source.width.toFloat().coerceAtLeast(1f)
        val targetHeight = (targetWidth * aspect).toInt().coerceAtLeast(1)
        val scaled = if (source.width == targetWidth && source.height == targetHeight) {
            source
        } else {
            Bitmap.createScaledBitmap(source, targetWidth, targetHeight, true)
        }

        val width = scaled.width
        val height = scaled.height
        val blackMatrix = Array(width) { BooleanArray(height) }
        for (x in 0 until width) {
            for (y in 0 until height) {
                val pixel = scaled.getPixel(x, y)
                val r = Color.red(pixel)
                val g = Color.green(pixel)
                val b = Color.blue(pixel)
                val gray = ((r * 38) + (g * 75) + (b * 15)) shr 7
                blackMatrix[x][y] = gray < 128
            }
        }
        return encodeMonochromeMatrix(blackMatrix, width, height, feedLines)
    }
}
