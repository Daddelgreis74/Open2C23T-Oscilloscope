package com.neodeck.fnirsi2c23t.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.protocol.GeneratorWave
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.viewmodel.GeneratorUiState
import java.util.Locale

private val FREQ_PRESETS = listOf(
    100 to "100 Hz",
    1_000 to "1 kHz",
    10_000 to "10 kHz",
    100_000 to "100 kHz",
    500_000 to "500 kHz",
    1_000_000 to "1 MHz",
)

@Composable
fun GeneratorTabletScreen(
    state: GeneratorUiState,
    strings: AppStrings,
    onToggleRun: (Boolean) -> Unit,
    onSelectWave: (GeneratorWave) -> Unit,
    onSetFrequency: (Int) -> Unit,
    onSetAmplitude: (Float) -> Unit,
    onSetDuty: (Int) -> Unit,
    onSetSweep: (Int, Int, Int, Int) -> Unit,
    onSetFm: (Int, Int, Int) -> Unit,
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
            Button(
                onClick = { onToggleRun(!state.running) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.running) LabColors.Red else LabColors.Green,
                    contentColor = Color.White,
                ),
            ) {
                Text(
                    text = if (state.running) strings.genOutputStop else strings.genOutputStart,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            GeneratorControlsCard(
                state = state,
                strings = strings,
                onSetFrequency = onSetFrequency,
                onSetAmplitude = onSetAmplitude,
                onSetDuty = onSetDuty,
                onSetSweep = onSetSweep,
                onSetFm = onSetFm,
                compact = true,
                modifier = Modifier.fillMaxWidth(),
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
                    Text(
                        text = strings.genWaveTitle,
                        color = LabColors.TextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.8.sp,
                    )
                    GeneratorWave.entries.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            pair.forEach { wave ->
                                val selected = state.wave == wave
                                OutlinedButton(
                                    onClick = { onSelectWave(wave) },
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    contentPadding = PaddingValues(horizontal = 8.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) LabColors.Cyan else LabColors.Border),
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        containerColor = if (selected) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                        contentColor = if (selected) LabColors.Cyan else LabColors.TextPrimary,
                                    ),
                                ) {
                                    Text(
                                        text = strings.genWaveLabels[wave] ?: wave.label,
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

    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Left: Waveform selection + master Output button
        Card(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = LabColors.Surface),
            border = BorderStroke(1.dp, LabColors.Border),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(
                    text = strings.genWaveTitle,
                    color = LabColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.sp,
                )

                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(GeneratorWave.entries) { wave ->
                        val selected = state.wave == wave
                        OutlinedButton(
                            onClick = { onSelectWave(wave) },
                            modifier = Modifier.height(56.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) LabColors.Cyan else LabColors.Border),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (selected) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                contentColor = if (selected) LabColors.Cyan else LabColors.TextPrimary,
                            ),
                        ) {
                            Text(
                                text = strings.genWaveLabels[wave] ?: wave.label,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            )
                        }
                    }
                }

                Button(
                    onClick = { onToggleRun(!state.running) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(60.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.running) LabColors.Red else LabColors.Green,
                        contentColor = Color.White,
                    ),
                ) {
                    Text(
                        text = if (state.running) strings.genOutputStop else strings.genOutputStart,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }

        // Right: Frequency, Amplitude, Duty
        GeneratorControlsCard(
            state = state,
            strings = strings,
            onSetFrequency = onSetFrequency,
            onSetAmplitude = onSetAmplitude,
            onSetDuty = onSetDuty,
            onSetSweep = onSetSweep,
            onSetFm = onSetFm,
            compact = false,
            modifier = Modifier
                .weight(1.2f)
                .fillMaxHeight(),
        )
    }
}

@Composable
private fun GeneratorControlsCard(
    state: GeneratorUiState,
    strings: AppStrings,
    onSetFrequency: (Int) -> Unit,
    onSetAmplitude: (Float) -> Unit,
    onSetDuty: (Int) -> Unit,
    onSetSweep: (Int, Int, Int, Int) -> Unit,
    onSetFm: (Int, Int, Int) -> Unit,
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
                modifier = (if (compact) Modifier.fillMaxWidth() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()))
                    .padding(if (compact) 14.dp else 20.dp),
                verticalArrangement = Arrangement.spacedBy(if (compact) 12.dp else 16.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(strings.genFrequency, color = LabColors.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = formatFrequency(state.frequencyHz),
                        color = LabColors.Cyan,
                        fontSize = if (compact) 30.sp else 36.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                    )
                }

                if (compact) {
                    FREQ_PRESETS.chunked(3).forEach { rowPresets ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            rowPresets.forEach { (hz, label) ->
                                OutlinedButton(
                                    onClick = { onSetFrequency(hz) },
                                    modifier = Modifier.weight(1f).height(42.dp),
                                    contentPadding = PaddingValues(horizontal = 4.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, if (state.frequencyHz == hz) LabColors.Cyan else LabColors.Border),
                                ) {
                                    Text(label, fontSize = 12.sp, color = LabColors.TextPrimary, maxLines = 1)
                                }
                            }
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        FREQ_PRESETS.forEach { (hz, label) ->
                            OutlinedButton(
                                onClick = { onSetFrequency(hz) },
                                modifier = Modifier.weight(1f).height(46.dp),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(
                                    1.dp,
                                    if (state.frequencyHz == hz) LabColors.Cyan else LabColors.Border,
                                ),
                            ) {
                                Text(label, fontSize = 12.sp, color = LabColors.TextPrimary, maxLines = 1)
                            }
                        }
                    }
                }

                Spacer(Modifier.height(4.dp))

                Column {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(strings.genAmplitude, color = LabColors.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Text(
                            text = String.format(Locale.US, "%.2f Vpp", state.amplitudeV),
                            color = LabColors.Green,
                            fontSize = 18.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Slider(
                        value = state.amplitudeV,
                        onValueChange = onSetAmplitude,
                        valueRange = 0.1f..3.3f,
                        colors = SliderDefaults.colors(thumbColor = LabColors.Green, activeTrackColor = LabColors.Green),
                    )
                }

                Column {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(strings.genDutyCycle, color = LabColors.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Text(
                            text = "${state.dutyPercent} %",
                            color = LabColors.Amber,
                            fontSize = 18.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Slider(
                        value = state.dutyPercent.toFloat(),
                        onValueChange = { onSetDuty(it.toInt()) },
                        valueRange = 1f..99f,
                        colors = SliderDefaults.colors(thumbColor = LabColors.Amber, activeTrackColor = LabColors.Amber),
                    )
                }

                // Sweep & FM Modulation
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(strings.genSweepModTitle, color = LabColors.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0 to strings.genSweepOff, 1 to strings.genSweepLin, 2 to strings.genSweepLog).forEach { (mode, label) ->
                            val active = state.sweepMode == mode
                            OutlinedButton(
                                onClick = { onSetSweep(mode, state.sweepMs, state.sweepStartHz, state.sweepStopHz) },
                                modifier = Modifier.weight(1f).height(40.dp),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(if (active) 2.dp else 1.dp, if (active) LabColors.Cyan else LabColors.Border),
                            ) {
                                Text(label, fontSize = 12.sp, color = if (active) LabColors.Cyan else LabColors.TextPrimary, maxLines = 1)
                            }
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            Triple(500, 100, 10_000) to "100–10k / 0.5s",
                            Triple(1000, 100, 100_000) to "100–100k / 1s",
                            Triple(2000, 20, 20_000) to "20–20k / 2s",
                        ).forEach { (cfg, label) ->
                            OutlinedButton(
                                onClick = { onSetSweep(if (state.sweepMode == 0) 1 else state.sweepMode, cfg.first, cfg.second, cfg.third) },
                                modifier = Modifier.weight(1f).height(38.dp),
                                contentPadding = PaddingValues(horizontal = 4.dp),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, LabColors.Border),
                            ) {
                                Text(label, fontSize = if (compact) 10.sp else 11.sp, color = LabColors.TextPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                    if (compact) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(0 to strings.genFmOff, 1 to strings.genFmOn).forEach { (mode, label) ->
                                val active = state.fmMode == mode
                                OutlinedButton(
                                    onClick = { onSetFm(mode, state.fmWave, state.fmHz) },
                                    modifier = Modifier.weight(1f).height(40.dp),
                                    contentPadding = PaddingValues(horizontal = 4.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(if (active) 2.dp else 1.dp, if (active) LabColors.Green else LabColors.Border),
                                ) {
                                    Text(label, fontSize = 12.sp, color = if (active) LabColors.Green else LabColors.TextPrimary, maxLines = 1)
                                }
                            }
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(0 to strings.genFmSine, 1 to strings.genFmTri, 2 to strings.genFmSq).forEach { (w, label) ->
                                val active = state.fmWave == w
                                OutlinedButton(
                                    onClick = { onSetFm(state.fmMode, w, state.fmHz) },
                                    modifier = Modifier.weight(1f).height(40.dp),
                                    contentPadding = PaddingValues(horizontal = 4.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(if (active) 2.dp else 1.dp, if (active) LabColors.Amber else LabColors.Border),
                                ) {
                                    Text(label, fontSize = 11.sp, color = if (active) LabColors.Amber else LabColors.TextPrimary, maxLines = 1)
                                }
                            }
                        }
                    } else {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(0 to strings.genFmOff, 1 to strings.genFmOn).forEach { (mode, label) ->
                                val active = state.fmMode == mode
                                OutlinedButton(
                                    onClick = { onSetFm(mode, state.fmWave, state.fmHz) },
                                    modifier = Modifier.weight(1f).height(40.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(if (active) 2.dp else 1.dp, if (active) LabColors.Green else LabColors.Border),
                                ) {
                                    Text(label, fontSize = 12.sp, color = if (active) LabColors.Green else LabColors.TextPrimary, maxLines = 1)
                                }
                            }
                            listOf(0 to strings.genFmSine, 1 to strings.genFmTri, 2 to strings.genFmSq).forEach { (w, label) ->
                                val active = state.fmWave == w
                                OutlinedButton(
                                    onClick = { onSetFm(state.fmMode, w, state.fmHz) },
                                    modifier = Modifier.weight(1f).height(40.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(if (active) 2.dp else 1.dp, if (active) LabColors.Amber else LabColors.Border),
                                ) {
                                    Text(label, fontSize = 11.sp, color = if (active) LabColors.Amber else LabColors.TextPrimary, maxLines = 1)
                                }
                            }
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("FM Hz", color = LabColors.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Text("${state.fmHz} Hz", color = LabColors.Cyan, fontSize = 14.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                    }
                    Slider(
                        value = state.fmHz.toFloat(),
                        onValueChange = { onSetFm(state.fmMode, state.fmWave, it.toInt()) },
                        valueRange = 1f..10f,
                        steps = 8,
                        colors = SliderDefaults.colors(thumbColor = LabColors.Cyan, activeTrackColor = LabColors.Cyan),
                    )
                }
            }
        }
}

private fun formatFrequency(hz: Int): String = when {
    hz >= 1_000_000 -> String.format(Locale.US, "%.3f MHz", hz / 1_000_000.0)
    hz >= 1_000 -> String.format(Locale.US, "%.2f kHz", hz / 1_000.0)
    else -> "$hz Hz"
}
