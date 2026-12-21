package com.neodeck.fnirsi2c23t.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.neodeck.fnirsi2c23t.R
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.protocol.DmmFunction
import com.neodeck.fnirsi2c23t.protocol.InstrumentTab
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.usb.UsbConnectionState
import com.neodeck.fnirsi2c23t.viewmodel.StudioUiState
import java.util.Locale

private data class PanelHotspot(
    val key: String,
    val left: Float,
    val top: Float,
    val width: Float,
    val height: Float,
    val longCapable: Boolean = false,
    val isDummy: Boolean = false,
)

private val PANEL_HOTSPOTS = listOf(
    // Row 1: Top 4 Function Keys (all long-press capable)
    PanelHotspot("MOVE", 0.18f, 0.51f, 0.135f, 0.045f, longCapable = true),
    PanelHotspot("F2", 0.35f, 0.51f, 0.135f, 0.045f, longCapable = true),
    PanelHotspot("F3", 0.52f, 0.51f, 0.135f, 0.045f, longCapable = true),
    PanelHotspot("F4", 0.69f, 0.51f, 0.125f, 0.045f, longCapable = true),
    // Left Column
    PanelHotspot("CH1", 0.18f, 0.583f, 0.125f, 0.047f, longCapable = true),
    PanelHotspot("AUTO", 0.18f, 0.647f, 0.125f, 0.047f, longCapable = true),
    PanelHotspot("POWER", 0.18f, 0.710f, 0.125f, 0.047f, isDummy = true),
    // Center Blue-Framed D-Pad
    PanelHotspot("UP", 0.42f, 0.589f, 0.16f, 0.04f),
    PanelHotspot("LEFT", 0.35f, 0.635f, 0.085f, 0.073f),
    PanelHotspot("OK", 0.443f, 0.643f, 0.114f, 0.055f),
    PanelHotspot("RIGHT", 0.57f, 0.635f, 0.085f, 0.073f),
    PanelHotspot("DOWN", 0.42f, 0.715f, 0.16f, 0.04f),
    // Right Column
    PanelHotspot("CH2", 0.695f, 0.583f, 0.125f, 0.047f),
    PanelHotspot("SAVE", 0.695f, 0.647f, 0.125f, 0.047f, longCapable = true),
    PanelHotspot("MENU", 0.695f, 0.710f, 0.125f, 0.047f),
)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun MiniDevicePanel(
    state: StudioUiState,
    strings: AppStrings,
    onKey: (String) -> Unit,
    onScreenshot: () -> Unit,
    onOpenSettings: () -> Unit,
    onCollapse: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var longPressMode by rememberSaveable { mutableStateOf(false) }
    val haptic = LocalHapticFeedback.current
    val isConnected = state.connection is UsbConnectionState.Connected

    Surface(
        color = LabColors.Surface,
        border = BorderStroke(1.dp, LabColors.Border),
        modifier = modifier
            .width(248.dp)
            .fillMaxHeight(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            // Compact header row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = strings.remoteTitle,
                    color = LabColors.Cyan,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.6.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 4.dp),
                )
                IconButton(
                    onClick = onCollapse,
                    modifier = Modifier.size(28.dp),
                ) {
                    Icon(
                        imageVector = Icons.Default.ChevronLeft,
                        contentDescription = null,
                        tint = LabColors.TextMuted,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            // Photorealistic interactive FNIRSI 2C23T device stage
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(440f / 760f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFF0B1120))
                    .border(
                        width = 1.dp,
                        color = LabColors.Cyan.copy(alpha = 0.22f),
                        shape = RoundedCornerShape(10.dp),
                    ),
            ) {
                val stageW = maxWidth
                val stageH = maxHeight

                Image(
                    painter = painterResource(id = R.drawable.fnirsi_2c23t_panel),
                    contentDescription = "FNIRSI 2C23T",
                    contentScale = ContentScale.FillBounds,
                    modifier = Modifier.fillMaxSize(),
                )

                // Glowing BNC port indicators
                val ch1Active = state.selectedTab == InstrumentTab.SCOPE && state.scope.showCh1
                val ch2Active = state.selectedTab == InstrumentTab.SCOPE && state.scope.showCh2
                val genActive = state.selectedTab == InstrumentTab.GENERATOR && state.generator.running

                BncGlowIndicator(
                    active = ch1Active,
                    color = Color(0xFFFACC15),
                    left = stageW * 0.235f,
                    top = stageH * 0.02f,
                    width = stageW * 0.13f,
                    height = stageH * 0.075f,
                )
                BncGlowIndicator(
                    active = ch2Active,
                    color = Color(0xFF22D3EE),
                    left = stageW * 0.435f,
                    top = stageH * 0.02f,
                    width = stageW * 0.13f,
                    height = stageH * 0.075f,
                )
                BncGlowIndicator(
                    active = genActive,
                    color = Color(0xFFA78BFA),
                    left = stageW * 0.635f,
                    top = stageH * 0.02f,
                    width = stageW * 0.13f,
                    height = stageH * 0.075f,
                )

                // Live Mini-LCD Overlay
                val isScopeTab = state.selectedTab == InstrumentTab.SCOPE
                val (lcdMode, lcdValue, lcdSub) = remember(state) {
                    when (state.selectedTab) {
                        InstrumentTab.DMM -> {
                            val valText = "${state.dmm.valueText} ${state.dmm.unitText}".trim()
                            val portHint = when (state.dmm.activeFunction) {
                                DmmFunction.DCA, DmmFunction.ACA -> "10A + COM"
                                DmmFunction.DCMA, DmmFunction.ACMA -> "mA + COM"
                                DmmFunction.LIVE -> "VΩ"
                                else -> "VΩ + COM"
                            }
                            Triple("DMM • ${state.dmm.subtypeText}", valText, portHint)
                        }

                        InstrumentTab.SCOPE -> {
                            val runLabel = if (state.scope.running) "RUN" else "HOLD"
                            Triple(
                                "SCOPE • $runLabel ${state.scope.timebase}",
                                state.scope.timebase,
                                "CH1 ${state.scope.ch1Vdiv} | CH2 ${state.scope.ch2Vdiv}",
                            )
                        }

                        InstrumentTab.GENERATOR -> {
                            val hz = state.generator.frequencyHz
                            val freqText = when {
                                hz >= 1_000_000 -> String.format(Locale.US, "%.2f MHz", hz / 1_000_000.0)
                                hz >= 1_000 -> String.format(Locale.US, "%.2f kHz", hz / 1_000.0)
                                else -> "$hz Hz"
                            }
                            val ampText = String.format(Locale.US, "%.1fV", state.generator.amplitudeV)
                            Triple("GEN • ${state.generator.wave.name}", freqText, ampText)
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .offset(x = stageW * 0.205f, y = stageH * 0.195f)
                        .size(width = stageW * 0.59f, height = stageH * 0.245f)
                        .clip(RoundedCornerShape(4.dp))
                        .background(Color(0xE0020617))
                        .padding(
                            horizontal = if (isScopeTab) 4.dp else 6.dp,
                            vertical = if (isScopeTab) 3.dp else 4.dp,
                        ),
                ) {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.spacedBy(if (isScopeTab) 2.dp else 0.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = lcdMode,
                                color = LabColors.Cyan,
                                fontSize = if (isScopeTab) 7.5.sp else 8.5.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = "●",
                                color = if (isConnected) LabColors.Green else LabColors.TextMuted,
                                fontSize = 8.sp,
                            )
                        }
                        if (isScopeTab) {
                            MiniScopeCanvas(
                                ch1Wave = state.scope.ch1Wave,
                                ch2Wave = state.scope.ch2Wave,
                                showCh1 = state.scope.showCh1,
                                showCh2 = state.scope.showCh2,
                                ch1OffsetDiv = state.scope.ch1OffsetDiv,
                                ch2OffsetDiv = state.scope.ch2OffsetDiv,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .weight(1f)
                                    .clip(RoundedCornerShape(2.dp))
                                    .background(Color(0xFF030712)),
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .weight(1f),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = lcdValue,
                                    color = Color(0xFFF8FAFC),
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    textAlign = TextAlign.Center,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                        Text(
                            text = lcdSub,
                            color = LabColors.TextMuted,
                            fontSize = if (isScopeTab) 7.5.sp else 9.sp,
                            fontFamily = FontFamily.Monospace,
                            textAlign = TextAlign.Center,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                // All 15 aligned button hotspots
                PANEL_HOTSPOTS.forEach { spot ->
                    val highlightLong = longPressMode && spot.longCapable
                    val borderColor = when {
                        highlightLong -> LabColors.Amber
                        else -> Color.Transparent
                    }
                    val bgColor = when {
                        highlightLong -> LabColors.Amber.copy(alpha = 0.18f)
                        else -> Color.Transparent
                    }
                    val interactionSource = remember { MutableInteractionSource() }

                    Box(
                        modifier = Modifier
                            .offset(x = stageW * spot.left, y = stageH * spot.top)
                            .size(width = stageW * spot.width, height = stageH * spot.height)
                            .clip(RoundedCornerShape(5.dp))
                            .background(bgColor)
                            .then(
                                if (highlightLong) {
                                    Modifier.border(1.5.dp, borderColor, RoundedCornerShape(5.dp))
                                } else {
                                    Modifier
                                }
                            )
                            .combinedClickable(
                                interactionSource = interactionSource,
                                indication = null,
                                enabled = !spot.isDummy,
                                onClick = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    val cmdKey = if (longPressMode && spot.longCapable) {
                                        "${spot.key}:LONG"
                                    } else {
                                        spot.key
                                    }
                                    onKey(cmdKey)
                                },
                                onLongClick = if (spot.longCapable) {
                                    {
                                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                        onKey("${spot.key}:LONG")
                                    }
                                } else {
                                    null
                                },
                            ),
                    )
                }

                // Bottom 4 DMM Banana Jack Insertion Guide Rings
                val inDmm = state.selectedTab == InstrumentTab.DMM
                val fn = state.dmm.activeFunction
                val jack10AActive = inDmm && (fn == DmmFunction.DCA || fn == DmmFunction.ACA)
                val jackMAActive = inDmm && (fn == DmmFunction.DCMA || fn == DmmFunction.ACMA)
                val jackCOMActive = inDmm && fn != DmmFunction.LIVE
                val jackVActive = inDmm && fn != DmmFunction.DCA && fn != DmmFunction.ACA &&
                    fn != DmmFunction.DCMA && fn != DmmFunction.ACMA

                JackGlowRing(
                    active = jack10AActive,
                    color = Color(0xFFEF4444),
                    left = stageW * 0.182f,
                    top = stageH * 0.820f,
                    width = stageW * 0.125f,
                    height = stageH * 0.072f,
                )
                JackGlowRing(
                    active = jackMAActive,
                    color = Color(0xFFEF4444),
                    left = stageW * 0.356f,
                    top = stageH * 0.820f,
                    width = stageW * 0.125f,
                    height = stageH * 0.072f,
                )
                JackGlowRing(
                    active = jackCOMActive,
                    color = Color(0xFFE2E8F0),
                    left = stageW * 0.530f,
                    top = stageH * 0.820f,
                    width = stageW * 0.125f,
                    height = stageH * 0.072f,
                )
                JackGlowRing(
                    active = jackVActive,
                    color = Color(0xFFEF4444),
                    left = stageW * 0.700f,
                    top = stageH * 0.820f,
                    width = stageW * 0.125f,
                    height = stageH * 0.072f,
                )
            }

            // Long-press toggle row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(
                    checked = longPressMode,
                    onCheckedChange = { longPressMode = it },
                    colors = CheckboxDefaults.colors(
                        checkedColor = LabColors.Amber,
                        uncheckedColor = LabColors.TextMuted,
                        checkmarkColor = Color(0xFF0B1220),
                    ),
                    modifier = Modifier.size(28.dp),
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = strings.remoteLongPress,
                    color = if (longPressMode) LabColors.Amber else LabColors.TextMuted,
                    fontSize = 11.sp,
                    fontWeight = if (longPressMode) FontWeight.Bold else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            // Quick action buttons: SHOT, RUN/STOP, Settings
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                OutlinedButton(
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onScreenshot()
                    },
                    shape = RoundedCornerShape(6.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                    border = BorderStroke(1.dp, LabColors.Green.copy(alpha = 0.5f)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = LabColors.Green.copy(alpha = 0.12f),
                        contentColor = LabColors.Green,
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .height(34.dp),
                ) {
                    Text("SHOT", fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                }

                OutlinedButton(
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onKey("OK")
                    },
                    shape = RoundedCornerShape(6.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                    border = BorderStroke(1.dp, LabColors.Red.copy(alpha = 0.55f)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = LabColors.Red.copy(alpha = 0.14f),
                        contentColor = LabColors.Red,
                    ),
                    modifier = Modifier
                        .weight(1.1f)
                        .height(34.dp),
                ) {
                    Text(
                        text = if (state.scope.running) "STOP" else "RUN",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                    )
                }

                OutlinedButton(
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onOpenSettings()
                    },
                    shape = RoundedCornerShape(6.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                    border = BorderStroke(1.dp, LabColors.Border),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = LabColors.SurfaceAlt,
                        contentColor = LabColors.TextPrimary,
                    ),
                    modifier = Modifier
                        .weight(1.1f)
                        .height(34.dp),
                ) {
                    Icon(
                        imageVector = Icons.Default.Settings,
                        contentDescription = null,
                        modifier = Modifier.size(12.dp),
                    )
                    Spacer(Modifier.width(3.dp))
                    Text(
                        text = strings.remoteSettings,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun MiniScopeCanvas(
    ch1Wave: List<Int>,
    ch2Wave: List<Int>,
    showCh1: Boolean,
    showCh2: Boolean,
    ch1OffsetDiv: Float,
    ch2OffsetDiv: Float,
    modifier: Modifier = Modifier,
) {
    val countsPerDiv = 20000f / 754f
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return@Canvas

        clipRect {
            val gridColor = Color(0xFF1E293B)
            val axisColor = Color(0xFF334155)
            val xDivs = 12
            val yDivs = 8
            val divX = w / xDivs
            val divY = h / yDivs

            for (i in 1 until xDivs) {
                val x = i * divX
                drawLine(
                    color = if (i == xDivs / 2) axisColor else gridColor,
                    start = Offset(x, 0f),
                    end = Offset(x, h),
                    strokeWidth = if (i == xDivs / 2) 0.8.dp.toPx() else 0.5.dp.toPx(),
                )
            }
            for (j in 1 until yDivs) {
                val y = j * divY
                drawLine(
                    color = if (j == yDivs / 2) axisColor else gridColor,
                    start = Offset(0f, y),
                    end = Offset(w, y),
                    strokeWidth = if (j == yDivs / 2) 0.8.dp.toPx() else 0.5.dp.toPx(),
                )
            }

            fun drawWave(wave: List<Int>, color: Color, offsetDiv: Float) {
                if (wave.size < 2) return
                val path = Path()
                val centerY = (h / 2f) - offsetDiv * divY
                val n = wave.size
                for (i in 0 until n) {
                    val x = (i.toFloat() / (n - 1)) * w
                    val delta = wave[i] - 128
                    val y = centerY - (delta / countsPerDiv) * divY
                    if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                drawPath(
                    path = path,
                    color = color,
                    style = Stroke(width = 1.5.dp.toPx(), cap = StrokeCap.Round),
                )
            }

            if (showCh1) drawWave(ch1Wave, Color(0xFFFACC15), ch1OffsetDiv)
            if (showCh2) drawWave(ch2Wave, Color(0xFF00F2FE), ch2OffsetDiv)
        }
    }
}

@Composable
private fun BncGlowIndicator(
    active: Boolean,
    color: Color,
    left: Dp,
    top: Dp,
    width: Dp,
    height: Dp,
) {
    if (!active) return
    Box(
        modifier = Modifier
            .offset(x = left, y = top)
            .size(width = width, height = height)
            .shadow(elevation = 6.dp, shape = RoundedCornerShape(4.dp), ambientColor = color, spotColor = color)
            .background(color.copy(alpha = 0.14f), RoundedCornerShape(4.dp))
            .border(2.dp, color, RoundedCornerShape(4.dp)),
    )
}

@Composable
private fun JackGlowRing(
    active: Boolean,
    color: Color,
    left: Dp,
    top: Dp,
    width: Dp,
    height: Dp,
) {
    if (!active) return
    Box(
        modifier = Modifier
            .offset(x = left, y = top)
            .size(width = width, height = height)
            .shadow(elevation = 8.dp, shape = CircleShape, ambientColor = color, spotColor = color)
            .background(color.copy(alpha = 0.12f), CircleShape)
            .border(2.dp, color, CircleShape),
    )
}
