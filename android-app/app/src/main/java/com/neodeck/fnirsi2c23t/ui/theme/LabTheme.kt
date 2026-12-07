package com.neodeck.fnirsi2c23t.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object LabColors {
    val Bg = Color(0xFF0B1220)
    val Surface = Color(0xFF111B2E)
    val SurfaceAlt = Color(0xFF18243A)
    val Border = Color(0xFF24344F)
    val Cyan = Color(0xFF38BDF8)
    val Green = Color(0xFF22C55E)
    val Amber = Color(0xFFF59E0B)
    val Red = Color(0xFFEF4444)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextMuted = Color(0xFF94A3B8)
    val OledBg = Color(0xFF060B14)
}

private val LabColorScheme = darkColorScheme(
    primary = LabColors.Cyan,
    onPrimary = Color(0xFF04101A),
    secondary = LabColors.Green,
    onSecondary = Color(0xFF041A0B),
    tertiary = LabColors.Amber,
    background = LabColors.Bg,
    onBackground = LabColors.TextPrimary,
    surface = LabColors.Surface,
    onSurface = LabColors.TextPrimary,
    surfaceVariant = LabColors.SurfaceAlt,
    onSurfaceVariant = LabColors.TextMuted,
    outline = LabColors.Border,
    error = LabColors.Red,
)

@Composable
fun FnirsiLabTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LabColorScheme,
        content = content,
    )
}
