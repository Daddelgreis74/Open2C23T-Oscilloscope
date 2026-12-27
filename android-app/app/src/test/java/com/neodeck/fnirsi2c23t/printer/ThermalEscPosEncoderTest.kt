package com.neodeck.fnirsi2c23t.printer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class ThermalEscPosEncoderTest {
    @Test
    fun setDensityProducesWalkPrintHeader() {
        assertArrayEquals(byteArrayOf(0x1B, 0x23, 0x4E, 12), ThermalEscPosEncoder.setDensity(0))
        assertArrayEquals(byteArrayOf(0x1B, 0x23, 0x4E, 18), ThermalEscPosEncoder.setDensity(1))
        assertArrayEquals(byteArrayOf(0x1B, 0x23, 0x4E, 25), ThermalEscPosEncoder.setDensity(2))
    }

    @Test
    fun feedPaperAppendsEscDAndLiteralLineFeeds() {
        val feed = ThermalEscPosEncoder.feedPaper(3)
        assertArrayEquals(byteArrayOf(0x1B, 0x64, 3, 0x0A, 0x0A, 0x0A), feed)
    }

    @Test
    fun encodeMonochromeMatrixPacksMsbFirst() {
        val width = 8
        val height = 2
        val matrix = Array(width) { BooleanArray(height) }
        // Row 0: 10101010 (0xAA)
        matrix[0][0] = true
        matrix[2][0] = true
        matrix[4][0] = true
        matrix[6][0] = true
        // Row 1: 11110000 (0xF0)
        matrix[0][1] = true
        matrix[1][1] = true
        matrix[2][1] = true
        matrix[3][1] = true

        val encoded = ThermalEscPosEncoder.encodeMonochromeMatrix(matrix, width, height, feedLines = 0)
        // ESC @ (2) + ESC a 1 (3) + GS v 0 00 xL xH yL yH (8) + 2 raster bytes = 15
        assertEquals(15, encoded.size)
        // GS v 0 header
        assertEquals(0x1D.toByte(), encoded[5])
        assertEquals(0x76.toByte(), encoded[6])
        assertEquals(0x30.toByte(), encoded[7])
        assertEquals(0x00.toByte(), encoded[8])
        assertEquals(1.toByte(), encoded[9])  // xL = 1 byte wide
        assertEquals(0.toByte(), encoded[10]) // xH
        assertEquals(2.toByte(), encoded[11]) // yL = 2 rows
        assertEquals(0.toByte(), encoded[12]) // yH
        assertEquals(0xAA.toByte(), encoded[13])
        assertEquals(0xF0.toByte(), encoded[14])
    }
}
