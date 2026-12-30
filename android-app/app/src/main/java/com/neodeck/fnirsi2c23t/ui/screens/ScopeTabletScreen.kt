package com.neodeck.fnirsi2c23t.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.viewmodel.ScopeUiState
import java.util.Locale

private const val SCOPE_X_DIVS = 12
private const val SCOPE_Y_DIVS = 8
private const val COUNTS_PER_DIV = 20000f / 754f // ~26.525 raw counts/div (matches firmware & Windows Studio)

private val CH1_TRACE_COLOR = Color(0xFFFACC15) // Yellow (hardware CH1)
private val CH2_TRACE_COLOR = Color(0xFF00F2FE) // Cyan (hardware CH2)

@Composable
fun ScopeTabletScreen(
    state: ScopeUiState,
    strings: AppStrings,
    onKey: (String) -> Unit,
    onScreenshot: () -> Unit,
    onSetShowCh1: (Boolean) -> Unit,
    onSetShowCh2: (Boolean) -> Unit,
    onSetCh1Offset: (Float) -> Unit,
    onSetCh2Offset: (Float) -> Unit,
    onSetXOffset: (Float) -> Unit,
    onSetXZoom: (Float) -> Unit,
    onResetView: () -> Unit,
    onSetTrigger: (Int, Int, Int) -> Unit,
    onToggleCoupling: (Int) -> Unit,
    onOpenSettings: () -> Unit,
    isCompact: Boolean = false,
) {
    if (isCompact) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            ScopeDisplayCard(
                state = state,
                strings = strings,
                compact = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(310.dp),
            )
            ScopeControlsCard(
                state = state,
                strings = strings,
                onKey = onKey,
                onScreenshot = onScreenshot,
                onSetShowCh1 = onSetShowCh1,
                onSetShowCh2 = onSetShowCh2,
                onSetCh1Offset = onSetCh1Offset,
                onSetCh2Offset = onSetCh2Offset,
                onSetXOffset = onSetXOffset,
                onSetXZoom = onSetXZoom,
                onResetView = onResetView,
                onSetTrigger = onSetTrigger,
                onToggleCoupling = onToggleCoupling,
                onOpenSettings = onOpenSettings,
                scrollable = false,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScopeDisplayCard(
            state = state,
            strings = strings,
            compact = false,
            modifier = Modifier
                .weight(2.3f)
                .fillMaxHeight(),
        )
        ScopeControlsCard(
            state = state,
            strings = strings,
            onKey = onKey,
            onScreenshot = onScreenshot,
            onSetShowCh1 = onSetShowCh1,
            onSetShowCh2 = onSetShowCh2,
            onSetCh1Offset = onSetCh1Offset,
            onSetCh2Offset = onSetCh2Offset,
            onSetXOffset = onSetXOffset,
            onSetXZoom = onSetXZoom,
            onResetView = onResetView,
            onSetTrigger = onSetTrigger,
            onToggleCoupling = onToggleCoupling,
            onOpenSettings = onOpenSettings,
            scrollable = true,
            modifier = Modifier
                .weight(1.05f)
                .fillMaxHeight(),
        )
    }
}

@Composable
private fun ScopeDisplayCard(
    state: ScopeUiState,
    strings: AppStrings,
    compact: Boolean,
    modifier: Modifier = Modifier,
) {
        Card(
            modifier = modifier,
            shape = RoundedCornerShape(if (compact) 14.dp else 16.dp),
            colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(if (compact) 10.dp else 14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = if (compact) {
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
                    } else {
                        Modifier.fillMaxWidth()
                    },
                    horizontalArrangement = if (compact) Arrangement.spacedBy(14.dp) else Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ScopeMetricPill("TB", state.timebase, LabColors.TextPrimary)
                    ScopeMetricPill("CH1", "${state.ch1Vdiv} · ${state.ch1Freq} · ${state.ch1Vpp}", CH1_TRACE_COLOR)
                    ScopeMetricPill("CH2", "${state.ch2Vdiv} · ${state.ch2Freq} · ${state.ch2Vpp}", CH2_TRACE_COLOR)
                    ScopeMetricPill(
                        label = strings.scopeStateLabel,
                        value = if (state.running) strings.scopeRun else strings.scopeStop,
                        color = if (state.running) LabColors.Green else LabColors.Red,
                    )
                }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(LabColors.OledBg, RoundedCornerShape(12.dp))
                        .padding(8.dp),
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        if (size.width <= 1f || size.height <= 1f) return@Canvas
                        val divX = size.width / SCOPE_X_DIVS
                        val divY = size.height / SCOPE_Y_DIVS
                        val centerY = size.height / 2f

                        for (c in 1 until SCOPE_X_DIVS) {
                            val x = divX * c
                            val center = c == SCOPE_X_DIVS / 2
                            drawLine(
                                color = LabColors.Border.copy(alpha = if (center) 0.85f else 0.35f),
                                start = Offset(x, 0f),
                                end = Offset(x, size.height),
                                strokeWidth = if (center) 2f else 1f,
                            )
                        }
                        for (r in 1 until SCOPE_Y_DIVS) {
                            val y = divY * r
                            val center = r == SCOPE_Y_DIVS / 2
                            drawLine(
                                color = LabColors.Border.copy(alpha = if (center) 0.85f else 0.35f),
                                start = Offset(0f, y),
                                end = Offset(size.width, y),
                                strokeWidth = if (center) 2f else 1f,
                            )
                        }

                        val padY = 10f.coerceAtMost(size.height / 2f)
                        val maxY = (size.height - padY).coerceAtLeast(padY)
                        val ch1BaseY = (centerY - state.ch1OffsetDiv * divY).coerceIn(padY, maxY)
                        val ch2BaseY = (centerY - state.ch2OffsetDiv * divY).coerceIn(padY, maxY)

                        if (state.showCh1) {
                            drawGroundMarker(ch1BaseY, CH1_TRACE_COLOR)
                        }
                        if (state.showCh2) {
                            drawGroundMarker(ch2BaseY, CH2_TRACE_COLOR)
                        }

                        clipRect {
                            if (state.showCh1 && state.ch1Enabled && state.ch1Wave.size >= 2) {
                                drawWaveform(
                                    samples = state.ch1Wave,
                                    color = CH1_TRACE_COLOR,
                                    baseY = ch1BaseY,
                                    divY = divY,
                                    divX = divX,
                                    xOffsetDiv = state.xOffsetDiv,
                                    xZoom = state.xZoom,
                                )
                            }
                            if (state.showCh2 && state.ch2Enabled && state.ch2Wave.size >= 2) {
                                drawWaveform(
                                    samples = state.ch2Wave,
                                    color = CH2_TRACE_COLOR,
                                    baseY = ch2BaseY,
                                    divY = divY,
                                    divX = divX,
                                    xOffsetDiv = state.xOffsetDiv,
                                    xZoom = state.xZoom,
                                )
                            }
                        }
                    }

                    if (state.ch1Wave.isEmpty() && state.ch2Wave.isEmpty()) {
                        Text(
                            text = strings.scopeWaiting,
                            color = LabColors.TextMuted,
                            fontFamily = FontFamily.Monospace,
                            fontSize = if (compact) 12.sp else 14.sp,
                            modifier = Modifier.align(Alignment.Center),
                        )
                    }
                }
            }
        }
}

@Composable
private fun ScopeControlsCard(
    state: ScopeUiState,
    strings: AppStrings,
    onKey: (String) -> Unit,
    onScreenshot: () -> Unit,
    onSetShowCh1: (Boolean) -> Unit,
    onSetShowCh2: (Boolean) -> Unit,
    onSetCh1Offset: (Float) -> Unit,
    onSetCh2Offset: (Float) -> Unit,
    onSetXOffset: (Float) -> Unit,
    onSetXZoom: (Float) -> Unit,
    onResetView: () -> Unit,
    onSetTrigger: (Int, Int, Int) -> Unit,
    onToggleCoupling: (Int) -> Unit,
    onOpenSettings: () -> Unit,
    scrollable: Boolean,
    modifier: Modifier = Modifier,
) {
        Card(
            modifier = modifier,
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Column(
                modifier = (if (scrollable) Modifier.fillMaxSize().verticalScroll(rememberScrollState()) else Modifier.fillMaxWidth())
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = strings.scopeControlsTitle,
                    color = LabColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.sp,
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { onKey("OK") },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        contentPadding = PaddingValues(horizontal = 6.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (state.running) LabColors.Red else LabColors.Green,
                            contentColor = Color.White,
                        ),
                    ) {
                        Text(
                            text = if (state.running) strings.scopeStopHold else strings.scopeRunLive,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    Button(
                        onClick = { onKey("AUTO") },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        contentPadding = PaddingValues(horizontal = 6.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = LabColors.Cyan.copy(alpha = 0.2f),
                            contentColor = LabColors.Cyan,
                        ),
                        border = BorderStroke(1.dp, LabColors.Cyan),
                    ) {
                        Text(strings.scopeAutoSetup, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }

                // Channel visibility + Hardware channel toggles
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { onSetShowCh1(!state.showCh1) },
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp),
                        border = BorderStroke(
                            width = if (state.showCh1) 2.dp else 1.dp,
                            color = if (state.showCh1) CH1_TRACE_COLOR else LabColors.Border,
                        ),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (state.showCh1) CH1_TRACE_COLOR.copy(alpha = 0.14f) else Color.Transparent,
                        ),
                    ) {
                        Text(
                            text = if (state.showCh1) "CH1 ON" else "CH1 OFF",
                            color = if (state.showCh1) CH1_TRACE_COLOR else LabColors.TextMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }

                    OutlinedButton(
                        onClick = { onSetShowCh2(!state.showCh2) },
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp),
                        border = BorderStroke(
                            width = if (state.showCh2) 2.dp else 1.dp,
                            color = if (state.showCh2) CH2_TRACE_COLOR else LabColors.Border,
                        ),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (state.showCh2) CH2_TRACE_COLOR.copy(alpha = 0.14f) else Color.Transparent,
                        ),
                    ) {
                        Text(
                            text = if (state.showCh2) "CH2 ON" else "CH2 OFF",
                            color = if (state.showCh2) CH2_TRACE_COLOR else LabColors.TextMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }

                HorizontalDivider(color = LabColors.Border)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = strings.scopeOffsetsTitle,
                        color = LabColors.TextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.8.sp,
                    )
                    OutlinedButton(
                        onClick = onResetView,
                        modifier = Modifier.height(32.dp),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, LabColors.Border),
                    ) {
                        Text(strings.scopeResetView, fontSize = 11.sp, color = LabColors.TextPrimary)
                    }
                }

                OffsetSliderRow(
                    label = strings.scopeCh1Pos,
                    value = state.ch1OffsetDiv,
                    valueRange = -3.5f..3.5f,
                    color = CH1_TRACE_COLOR,
                    onValueChange = onSetCh1Offset,
                )

                OffsetSliderRow(
                    label = strings.scopeCh2Pos,
                    value = state.ch2OffsetDiv,
                    valueRange = -3.5f..3.5f,
                    color = CH2_TRACE_COLOR,
                    onValueChange = onSetCh2Offset,
                )

                OffsetSliderRow(
                    label = strings.scopeXPos,
                    value = state.xOffsetDiv,
                    valueRange = -6f..6f,
                    color = LabColors.Green,
                    onValueChange = onSetXOffset,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = strings.scopeZoom,
                        color = LabColors.TextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(end = 4.dp),
                    )
                    listOf(1f, 2f, 4f).forEach { z ->
                        val active = state.xZoom == z
                        OutlinedButton(
                            onClick = { onSetXZoom(z) },
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) LabColors.Cyan else LabColors.Border),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (active) LabColors.Cyan.copy(alpha = 0.16f) else Color.Transparent,
                            ),
                        ) {
                            Text(
                                text = "${z.toInt()}x",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (active) LabColors.Cyan else LabColors.TextPrimary,
                            )
                        }
                    }
                }

                HorizontalDivider(color = LabColors.Border)

                Text("TRIGGER / HW", color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0 to "AUTO", 1 to "NORM", 2 to "SNGL", 3 to "FREE").forEach { (modeId, label) ->
                        val active = state.triggerMode == modeId
                        OutlinedButton(
                            onClick = { onSetTrigger(modeId, state.triggerSource, state.triggerEdge) },
                            modifier = Modifier.weight(1f).height(36.dp),
                            contentPadding = PaddingValues(horizontal = 4.dp),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) LabColors.Cyan else LabColors.Border),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (active) LabColors.Cyan.copy(alpha = 0.16f) else Color.Transparent,
                            ),
                        ) {
                            Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = if (active) LabColors.Cyan else LabColors.TextPrimary)
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(1 to "SRC CH1", 2 to "SRC CH2").forEach { (srcId, label) ->
                        val active = state.triggerSource == srcId
                        val tint = if (srcId == 1) CH1_TRACE_COLOR else CH2_TRACE_COLOR
                        OutlinedButton(
                            onClick = { onSetTrigger(state.triggerMode, srcId, state.triggerEdge) },
                            modifier = Modifier.weight(1f).height(36.dp),
                            contentPadding = PaddingValues(horizontal = 4.dp),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) tint else LabColors.Border),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (active) tint.copy(alpha = 0.14f) else Color.Transparent,
                            ),
                        ) {
                            Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = if (active) tint else LabColors.TextPrimary)
                        }
                    }
                    OutlinedButton(
                        onClick = { onSetTrigger(state.triggerMode, state.triggerSource, if (state.triggerEdge == 0) 1 else 0) },
                        modifier = Modifier.weight(0.9f).height(36.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, LabColors.Border),
                    ) {
                        Text(if (state.triggerEdge == 0) "EDGE ↑" else "EDGE ↓", fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = LabColors.TextPrimary)
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(
                        onClick = { onToggleCoupling(1) },
                        modifier = Modifier.weight(1f).height(36.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, CH1_TRACE_COLOR.copy(alpha = 0.7f)),
                    ) {
                        Text(if (state.ch1Dc) "CH1 DC" else "CH1 AC", fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = CH1_TRACE_COLOR)
                    }
                    OutlinedButton(
                        onClick = { onToggleCoupling(2) },
                        modifier = Modifier.weight(1f).height(36.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, CH2_TRACE_COLOR.copy(alpha = 0.7f)),
                    ) {
                        Text(if (state.ch2Dc) "CH2 DC" else "CH2 AC", fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = CH2_TRACE_COLOR)
                    }
                    OutlinedButton(
                        onClick = onOpenSettings,
                        modifier = Modifier.weight(1f).height(36.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, LabColors.Border),
                    ) {
                        Text("⚙ Set.", fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, color = LabColors.TextPrimary)
                    }
                }

                HorizontalDivider(color = LabColors.Border)

                Text(strings.scopeNavTitle, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onKey("CH1") }, contentPadding = PaddingValues(horizontal = 4.dp), modifier = Modifier.weight(1f).height(40.dp)) {
                        Text("HW CH1", color = CH1_TRACE_COLOR, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                    OutlinedButton(onClick = { onKey("CH2") }, contentPadding = PaddingValues(horizontal = 4.dp), modifier = Modifier.weight(1f).height(40.dp)) {
                        Text("HW CH2", color = CH2_TRACE_COLOR, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                    OutlinedButton(onClick = { onKey("MOVE") }, contentPadding = PaddingValues(horizontal = 4.dp), modifier = Modifier.weight(1f).height(40.dp)) {
                        Text("MOVE", color = LabColors.TextPrimary, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onKey("LEFT") }, contentPadding = PaddingValues(0.dp), modifier = Modifier.weight(1f).height(44.dp)) { Text("◀") }
                    OutlinedButton(onClick = { onKey("UP") }, contentPadding = PaddingValues(0.dp), modifier = Modifier.weight(1f).height(44.dp)) { Text("▲") }
                    OutlinedButton(onClick = { onKey("DOWN") }, contentPadding = PaddingValues(0.dp), modifier = Modifier.weight(1f).height(44.dp)) { Text("▼") }
                    OutlinedButton(onClick = { onKey("RIGHT") }, contentPadding = PaddingValues(0.dp), modifier = Modifier.weight(1f).height(44.dp)) { Text("▶") }
                }

                OutlinedButton(
                    onClick = onScreenshot,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(44.dp),
                    border = BorderStroke(1.dp, LabColors.Border),
                ) {
                    Text(strings.scopeScreenshot, color = LabColors.TextPrimary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
}

@Composable
private fun OffsetSliderRow(
    label: String,
    value: Float,
    valueRange: ClosedFloatingPointRange<Float>,
    color: Color,
    onValueChange: (Float) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(label, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            Text(
                text = String.format(Locale.US, "%+.1f div", value),
                color = color,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
            )
        }
        Slider(
            value = value,
            onValueChange = onValueChange,
            valueRange = valueRange,
            colors = SliderDefaults.colors(
                thumbColor = color,
                activeTrackColor = color,
            ),
            modifier = Modifier.height(28.dp),
        )
    }
}

private fun DrawScope.drawGroundMarker(baseY: Float, color: Color) {
    drawLine(
        color = color.copy(alpha = 0.25f),
        start = Offset(0f, baseY),
        end = Offset(size.width, baseY),
        strokeWidth = 1.5f,
        pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f),
    )
    val tri = Path().apply {
        moveTo(0f, baseY - 8f)
        lineTo(12f, baseY)
        lineTo(0f, baseY + 8f)
        close()
    }
    drawPath(path = tri, color = color)
}

private fun DrawScope.drawWaveform(
    samples: List<Int>,
    color: Color,
    baseY: Float,
    divY: Float,
    divX: Float,
    xOffsetDiv: Float,
    xZoom: Float,
) {
    val path = Path()
    val denom = (samples.size - 1).coerceAtLeast(1)
    samples.forEachIndexed { idx, raw ->
        val normX = idx.toFloat() / denom
        val x = (normX - 0.5f) * size.width * xZoom + size.width * 0.5f + xOffsetDiv * divX
        val delta = raw.coerceIn(0, 255) - 128f
        val y = baseY - (delta / COUNTS_PER_DIV) * divY
        if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    drawPath(path = path, color = color, style = Stroke(width = 3f, cap = StrokeCap.Round))
}

@Composable
private fun ScopeMetricPill(label: String, value: String, color: Color) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(label, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Text(value, color = color, fontSize = 13.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
    }
}
