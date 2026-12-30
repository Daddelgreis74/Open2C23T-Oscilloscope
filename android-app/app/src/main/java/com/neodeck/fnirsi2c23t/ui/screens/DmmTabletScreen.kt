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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.protocol.DmmFunction
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.viewmodel.DmmUiState
import java.util.Locale

@Composable
fun DmmTabletScreen(
    state: DmmUiState,
    strings: AppStrings,
    onSelectFunction: (DmmFunction) -> Unit,
    onToggleHold: () -> Unit,
    onToggleRel: () -> Unit,
    onToggleRange: () -> Unit,
    onToggleBuzzer: () -> Unit,
    onResetStats: () -> Unit,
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
            OledDisplayCard(state = state, strings = strings, compact = true)

            TrendPlotCard(
                samples = state.trend,
                unit = state.unitText,
                strings = strings,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(175.dp),
            )

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
                border = BorderStroke(1.dp, LabColors.Border),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    DmmQuickControlsRows(
                        state = state,
                        strings = strings,
                        onToggleHold = onToggleHold,
                        onToggleRel = onToggleRel,
                        onToggleRange = onToggleRange,
                        onToggleBuzzer = onToggleBuzzer,
                        onResetStats = onResetStats,
                    )
                }
            }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
                border = BorderStroke(1.dp, LabColors.Border),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = strings.dmmRangeTitle,
                        color = LabColors.TextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.8.sp,
                    )
                    DmmFunction.entries.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            pair.forEach { fn ->
                                val selected = state.activeFunction == fn
                                OutlinedButton(
                                    onClick = { onSelectFunction(fn) },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    contentPadding = PaddingValues(horizontal = 8.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(
                                        width = if (selected) 2.dp else 1.dp,
                                        color = if (selected) LabColors.Cyan else LabColors.Border,
                                    ),
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        containerColor = if (selected) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                        contentColor = if (selected) LabColors.Cyan else LabColors.TextPrimary,
                                    ),
                                ) {
                                    Text(
                                        text = strings.dmmFunctionLabels[fn] ?: fn.label,
                                        fontSize = 13.sp,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                            if (pair.size == 1) {
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }
        return
    }

    val gridState = rememberLazyGridState()
    LaunchedEffect(state.activeFunction) {
        val idx = DmmFunction.entries.indexOf(state.activeFunction)
        if (idx >= 0) {
            gridState.animateScrollToItem(idx)
        }
    }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Left pane: OLED readout + stats + live trend chart
        Column(
            modifier = Modifier
                .weight(1.2f)
                .fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            OledDisplayCard(state = state, strings = strings, compact = false)
            TrendPlotCard(
                samples = state.trend,
                unit = state.unitText,
                strings = strings,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
            )
        }

        // Right pane: 14-mode selector + quick controls
        Card(
            modifier = Modifier
                .weight(0.95f)
                .fillMaxHeight(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = strings.dmmRangeTitle,
                    color = LabColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.sp,
                )

                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    state = gridState,
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(DmmFunction.entries) { fn ->
                        val selected = state.activeFunction == fn
                        OutlinedButton(
                            onClick = { onSelectFunction(fn) },
                            modifier = Modifier.height(54.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(
                                width = if (selected) 2.dp else 1.dp,
                                color = if (selected) LabColors.Cyan else LabColors.Border,
                            ),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (selected) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                contentColor = if (selected) LabColors.Cyan else LabColors.TextPrimary,
                            ),
                        ) {
                            Text(
                                text = strings.dmmFunctionLabels[fn] ?: fn.label,
                                fontSize = 14.sp,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            )
                        }
                    }
                }

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    DmmQuickControlsRows(
                        state = state,
                        strings = strings,
                        onToggleHold = onToggleHold,
                        onToggleRel = onToggleRel,
                        onToggleRange = onToggleRange,
                        onToggleBuzzer = onToggleBuzzer,
                        onResetStats = onResetStats,
                    )
                }
            }
        }
    }
}

@Composable
private fun DmmQuickControlsRows(
    state: DmmUiState,
    strings: AppStrings,
    onToggleHold: () -> Unit,
    onToggleRel: () -> Unit,
    onToggleRange: () -> Unit,
    onToggleBuzzer: () -> Unit,
    onResetStats: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ToggleActionBtn(strings.dmmHold, state.hold, LabColors.Amber, Modifier.weight(1f), onToggleHold)
        ToggleActionBtn(strings.dmmRel, state.relEnabled, LabColors.Cyan, Modifier.weight(1f), onToggleRel)
        ToggleActionBtn(
            label = if (state.autoRange) strings.dmmRangeAuto else strings.dmmRangeMan,
            active = !state.autoRange,
            activeColor = LabColors.Amber,
            modifier = Modifier.weight(1.3f),
            onClick = onToggleRange,
        )
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ToggleActionBtn(
            label = if (state.buzzerEnabled) strings.dmmBuzzerOn else strings.dmmBuzzerOff,
            active = state.buzzerEnabled,
            activeColor = LabColors.Green,
            modifier = Modifier.weight(1.1f),
            onClick = onToggleBuzzer,
        )
        OutlinedButton(
            onClick = onResetStats,
            modifier = Modifier
                .weight(1f)
                .height(48.dp),
            contentPadding = PaddingValues(horizontal = 6.dp),
            shape = RoundedCornerShape(10.dp),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Text(
                text = strings.dmmReset,
                color = LabColors.TextMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun OledDisplayCard(state: DmmUiState, strings: AppStrings, compact: Boolean = false) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(if (compact) 14.dp else 16.dp),
        colors = CardDefaults.cardColors(containerColor = LabColors.OledBg),
        border = BorderStroke(
            width = if (state.beepActive) 2.dp else 1.dp,
            color = if (state.beepActive) LabColors.Amber else LabColors.Border,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(if (compact) 14.dp else 20.dp),
            verticalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 14.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StatusTag(state.subtypeText, LabColors.Cyan)
                StatusTag(
                    text = if (state.autoRange) "RNG AUTO" else "RNG MAN",
                    color = if (state.autoRange) LabColors.Green else LabColors.Amber,
                )
                Text(
                    text = strings.dmmFunctionLabels[state.activeFunction] ?: state.activeFunction.label,
                    color = LabColors.TextPrimary,
                    fontSize = if (compact) 12.sp else 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    softWrap = false,
                )
                if (state.hold) StatusTag("HOLD", LabColors.Amber)
                if (state.relEnabled) StatusTag("REL Δ", LabColors.Cyan)
                if (state.beepActive) StatusTag("BEEP", LabColors.Amber)
                Text(
                    text = state.statusText,
                    color = if (state.statusText == "OK") LabColors.Green else LabColors.TextMuted,
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.End,
            ) {
                Text(
                    text = state.valueText,
                    color = if (state.beepActive) LabColors.Amber else LabColors.Cyan,
                    fontSize = if (compact) 52.sp else 76.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                )
                if (state.unitText.isNotEmpty()) {
                    Spacer(Modifier.width(if (compact) 8.dp else 12.dp))
                    Text(
                        text = state.unitText,
                        color = LabColors.TextPrimary,
                        fontSize = if (compact) 24.sp else 32.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(bottom = if (compact) 8.dp else 12.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                StatChip(strings.dmmStatMin, formatStat(state.minVal))
                StatChip(strings.dmmStatMax, formatStat(state.maxVal))
                StatChip(strings.dmmStatAvg, formatStat(state.avgVal))
                StatChip(strings.dmmStatSamples, state.sampleCount.toString())
            }
        }
    }
}

@Composable
private fun TrendPlotCard(
    samples: List<Double>,
    unit: String,
    strings: AppStrings,
    modifier: Modifier = Modifier,
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
        border = BorderStroke(1.dp, LabColors.Border),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = strings.dmmTrendTitle,
                    color = LabColors.TextMuted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 0.8.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = if (samples.isEmpty()) strings.dmmTrendWaiting else strings.dmmTrendPoints(samples.size, unit),
                    color = LabColors.Cyan,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    maxLines = 1,
                    softWrap = false,
                )
            }
            Spacer(Modifier.height(10.dp))
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(LabColors.OledBg, RoundedCornerShape(10.dp))
                    .padding(10.dp),
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    if (size.width <= 1f || size.height <= 1f) return@Canvas
                    val gridCols = 8
                    val gridRows = 4
                    for (c in 1 until gridCols) {
                        val x = size.width * c / gridCols
                        drawLine(LabColors.Border.copy(alpha = 0.45f), Offset(x, 0f), Offset(x, size.height), 1f)
                    }
                    for (r in 1 until gridRows) {
                        val y = size.height * r / gridRows
                        drawLine(LabColors.Border.copy(alpha = 0.45f), Offset(0f, y), Offset(size.width, y), 1f)
                    }

                    if (samples.size >= 2) {
                        val min = samples.minOrNull() ?: 0.0
                        val max = samples.maxOrNull() ?: 1.0
                        val span = (max - min).takeIf { it > 1e-6 } ?: 1.0
                        val path = Path()
                        samples.forEachIndexed { idx, v ->
                            val x = size.width * idx / (samples.size - 1).coerceAtLeast(1)
                            val norm = ((v - min) / span).toFloat().coerceIn(0f, 1f)
                            val y = size.height * (0.9f - norm * 0.8f)
                            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                        }
                        drawPath(
                            path = path,
                            color = LabColors.Cyan,
                            style = Stroke(width = 3.5f, cap = StrokeCap.Round),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StatusTag(text: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = color.copy(alpha = 0.18f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.6f)),
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
        )
    }
}

@Composable
private fun StatChip(label: String, value: String) {
    Column {
        Text(label, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        Text(value, color = LabColors.TextPrimary, fontSize = 16.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun ToggleActionBtn(
    label: String,
    active: Boolean,
    activeColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Button(
        onClick = onClick,
        modifier = modifier.height(48.dp),
        contentPadding = PaddingValues(horizontal = 6.dp),
        shape = RoundedCornerShape(10.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = if (active) activeColor.copy(alpha = 0.22f) else LabColors.SurfaceAlt,
            contentColor = if (active) activeColor else LabColors.TextPrimary,
        ),
        border = BorderStroke(1.dp, if (active) activeColor else LabColors.Border),
    ) {
        Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

private fun formatStat(v: Double?): String =
    v?.let { String.format(Locale.US, "%.3f", it) } ?: "--"
