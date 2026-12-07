package com.neodeck.fnirsi2c23t.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.viewmodel.ScopeUiState

@Composable
fun ScopeTabletScreen(
    state: ScopeUiState,
    strings: AppStrings,
    onKey: (String) -> Unit,
    onScreenshot: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Left: Oscilloscope canvas + telemetry strip
        Card(
            modifier = Modifier
                .weight(2.4f)
                .fillMaxHeight(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ScopeMetricPill("TB", state.timebase, LabColors.TextPrimary)
                    ScopeMetricPill("CH1", "${state.ch1Vdiv} · ${state.ch1Freq} · ${state.ch1Vpp}", LabColors.Cyan)
                    ScopeMetricPill("CH2", "${state.ch2Vdiv} · ${state.ch2Freq} · ${state.ch2Vpp}", LabColors.Amber)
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
                        val cols = 10
                        val rows = 8
                        for (c in 1 until cols) {
                            val x = size.width * c / cols
                            val center = c == cols / 2
                            drawLine(
                                color = LabColors.Border.copy(alpha = if (center) 0.85f else 0.35f),
                                start = Offset(x, 0f),
                                end = Offset(x, size.height),
                                strokeWidth = if (center) 2f else 1f,
                            )
                        }
                        for (r in 1 until rows) {
                            val y = size.height * r / rows
                            val center = r == rows / 2
                            drawLine(
                                color = LabColors.Border.copy(alpha = if (center) 0.85f else 0.35f),
                                start = Offset(0f, y),
                                end = Offset(size.width, y),
                                strokeWidth = if (center) 2f else 1f,
                            )
                        }

                        if (state.ch1Enabled && state.ch1Wave.size >= 2) {
                            drawWaveform(state.ch1Wave, LabColors.Cyan)
                        }
                        if (state.ch2Enabled && state.ch2Wave.size >= 2) {
                            drawWaveform(state.ch2Wave, LabColors.Amber)
                        }
                    }

                    if (state.ch1Wave.isEmpty() && state.ch2Wave.isEmpty()) {
                        Text(
                            text = strings.scopeWaiting,
                            color = LabColors.TextMuted,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier.align(Alignment.Center),
                        )
                    }
                }
            }
        }

        // Right: Touch remote controls
        Card(
            modifier = Modifier
                .weight(0.9f)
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
                    text = strings.scopeControlsTitle,
                    color = LabColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.sp,
                )

                Button(
                    onClick = { onKey("RUN") },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.running) LabColors.Red else LabColors.Green,
                        contentColor = Color.White,
                    ),
                ) {
                    Text(if (state.running) strings.scopeStopHold else strings.scopeRunLive, fontWeight = FontWeight.Bold)
                }

                Button(
                    onClick = { onKey("AUTO") },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = LabColors.Cyan.copy(alpha = 0.2f),
                        contentColor = LabColors.Cyan,
                    ),
                    border = BorderStroke(1.dp, LabColors.Cyan),
                ) {
                    Text(strings.scopeAutoSetup, fontWeight = FontWeight.Bold)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { onKey("CH1") },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        border = BorderStroke(1.dp, LabColors.Cyan),
                    ) {
                        Text("CH1", color = LabColors.Cyan, fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = { onKey("CH2") },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        border = BorderStroke(1.dp, LabColors.Amber),
                    ) {
                        Text("CH2", color = LabColors.Amber, fontWeight = FontWeight.Bold)
                    }
                }

                Spacer(Modifier.height(6.dp))
                Text(strings.scopeNavTitle, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onKey("LEFT") }, modifier = Modifier.weight(1f).height(48.dp)) { Text("◀") }
                    OutlinedButton(onClick = { onKey("UP") }, modifier = Modifier.weight(1f).height(48.dp)) { Text("▲") }
                    OutlinedButton(onClick = { onKey("DOWN") }, modifier = Modifier.weight(1f).height(48.dp)) { Text("▼") }
                    OutlinedButton(onClick = { onKey("RIGHT") }, modifier = Modifier.weight(1f).height(48.dp)) { Text("▶") }
                }

                Spacer(Modifier.weight(1f))

                OutlinedButton(
                    onClick = onScreenshot,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    border = BorderStroke(1.dp, LabColors.Border),
                ) {
                    Text(strings.scopeScreenshot, color = LabColors.TextPrimary, fontSize = 12.sp)
                }
            }
        }
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawWaveform(samples: List<Int>, color: Color) {
    val path = Path()
    val denom = (samples.size - 1).coerceAtLeast(1)
    samples.forEachIndexed { idx, raw ->
        val x = size.width * idx / denom
        val clamped = raw.coerceIn(0, 255)
        val y = size.height * (1f - clamped / 255f)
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
