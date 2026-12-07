package com.neodeck.fnirsi2c23t

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ElectricBolt
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material.icons.filled.Waves
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.neodeck.fnirsi2c23t.protocol.InstrumentTab
import com.neodeck.fnirsi2c23t.ui.screens.DmmTabletScreen
import com.neodeck.fnirsi2c23t.ui.screens.GeneratorTabletScreen
import com.neodeck.fnirsi2c23t.ui.screens.ScopeTabletScreen
import com.neodeck.fnirsi2c23t.ui.theme.FnirsiLabTheme
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.usb.UsbConnectionState
import com.neodeck.fnirsi2c23t.viewmodel.StudioUiState
import com.neodeck.fnirsi2c23t.viewmodel.StudioViewModel

class MainActivity : ComponentActivity() {
    private val viewModel: StudioViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            FnirsiLabTheme {
                val state by viewModel.uiState.collectAsStateWithLifecycle()
                StudioTabletShell(
                    state = state,
                    viewModel = viewModel,
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        viewModel.connectUsb()
    }
}

@Composable
private fun StudioTabletShell(
    state: StudioUiState,
    viewModel: StudioViewModel,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(LabColors.Bg)
            .safeDrawingPadding(),
    ) {
        TopLabBar(
            state = state,
            onConnect = viewModel::connectUsb,
            onDisconnect = viewModel::disconnectUsb,
        )

        Row(modifier = Modifier.fillMaxSize()) {
            NavigationRail(
                containerColor = LabColors.Surface,
                modifier = Modifier.fillMaxHeight(),
            ) {
                Spacer(Modifier.height(12.dp))
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.DMM,
                    onClick = { viewModel.selectTab(InstrumentTab.DMM) },
                    icon = { Icon(Icons.Default.ElectricBolt, contentDescription = "Multimeter") },
                    label = { Text("DMM") },
                    colors = railItemColors(),
                )
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.SCOPE,
                    onClick = { viewModel.selectTab(InstrumentTab.SCOPE) },
                    icon = { Icon(Icons.Default.ShowChart, contentDescription = "Oszilloskop") },
                    label = { Text("Scope") },
                    colors = railItemColors(),
                )
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.GENERATOR,
                    onClick = { viewModel.selectTab(InstrumentTab.GENERATOR) },
                    icon = { Icon(Icons.Default.Waves, contentDescription = "Generator") },
                    label = { Text("Gen") },
                    colors = railItemColors(),
                )
            }

            Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                when (state.selectedTab) {
                    InstrumentTab.DMM -> DmmTabletScreen(
                        state = state.dmm,
                        onSelectFunction = viewModel::selectDmmFunction,
                        onToggleHold = viewModel::toggleHold,
                        onToggleRel = viewModel::toggleRel,
                        onToggleBuzzer = viewModel::toggleBuzzer,
                        onResetStats = viewModel::resetDmmStats,
                    )

                    InstrumentTab.SCOPE -> ScopeTabletScreen(
                        state = state.scope,
                        onKey = viewModel::sendScopeKey,
                        onScreenshot = viewModel::triggerScreenshot,
                    )

                    InstrumentTab.GENERATOR -> GeneratorTabletScreen(
                        state = state.generator,
                        onToggleRun = viewModel::setGeneratorRunning,
                        onSelectWave = viewModel::setGeneratorWave,
                        onSetFrequency = viewModel::setGeneratorFrequency,
                        onSetAmplitude = viewModel::setGeneratorAmplitude,
                        onSetDuty = viewModel::setGeneratorDuty,
                    )
                }
            }
        }
    }
}

@Composable
private fun TopLabBar(
    state: StudioUiState,
    onConnect: () -> Unit,
    onDisconnect: () -> Unit,
) {
    Surface(
        color = LabColors.Surface,
        border = BorderStroke(1.dp, LabColors.Border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "FNIRSI 2C23T STUDIO",
                color = LabColors.Cyan,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.sp,
            )
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = LabColors.SurfaceAlt,
                border = BorderStroke(1.dp, LabColors.Border),
            ) {
                Text(
                    text = "ANDROID TABLET v${BuildConfig.VERSION_NAME}",
                    color = LabColors.TextMuted,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }

            if (state.firmwareVersion.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = LabColors.Green.copy(alpha = 0.14f),
                    border = BorderStroke(1.dp, LabColors.Green.copy(alpha = 0.5f)),
                ) {
                    Text(
                        text = "FW ${state.firmwareVersion} ${state.hardwareRev}".trim(),
                        color = LabColors.Green,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }

            Spacer(Modifier.weight(1f))

            val (statusLabel, statusColor) = when (val c = state.connection) {
                is UsbConnectionState.Connected -> c.deviceName to LabColors.Green
                is UsbConnectionState.RequestingPermission -> "USB-Freigabe..." to LabColors.Amber
                is UsbConnectionState.Error -> c.message to LabColors.Red
                UsbConnectionState.Disconnected -> "Kein 2C23T über USB-C" to LabColors.TextMuted
            }

            Icon(Icons.Default.Usb, contentDescription = null, tint = statusColor)
            Text(
                text = statusLabel,
                color = statusColor,
                fontSize = 13.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.width(6.dp))

            val connected = state.connection is UsbConnectionState.Connected
            Button(
                onClick = if (connected) onDisconnect else onConnect,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (connected) LabColors.Red else LabColors.Green,
                    contentColor = Color.White,
                ),
            ) {
                Text(
                    text = if (connected) "TRENNEN" else "USB-C VERBINDEN",
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                )
            }
        }
    }
}

@Composable
private fun railItemColors() = NavigationRailItemDefaults.colors(
    selectedIconColor = LabColors.Cyan,
    selectedTextColor = LabColors.Cyan,
    indicatorColor = LabColors.Cyan.copy(alpha = 0.18f),
    unselectedIconColor = LabColors.TextMuted,
    unselectedTextColor = LabColors.TextMuted,
)
