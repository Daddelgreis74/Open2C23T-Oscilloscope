package com.neodeck.fnirsi2c23t

import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ShowChart
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ElectricBolt
import androidx.compose.material.icons.filled.SettingsRemote
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material.icons.filled.Waves
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.neodeck.fnirsi2c23t.i18n.AppLanguage
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.i18n.AppStringsProvider
import com.neodeck.fnirsi2c23t.protocol.InstrumentTab
import com.neodeck.fnirsi2c23t.ui.components.MiniDevicePanel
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
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveFullscreen()
        setContent {
            FnirsiLabTheme {
                val state by viewModel.uiState.collectAsStateWithLifecycle()

                StudioTabletShell(
                    state = state,
                    viewModel = viewModel,
                    onCloseApp = {
                        viewModel.disconnectUsb()
                        finishAndRemoveTask()
                    },
                )
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        viewModel.connectUsb()
    }

    private fun applyImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }
}

@Composable
private fun StudioTabletShell(
    state: StudioUiState,
    viewModel: StudioViewModel,
    onCloseApp: () -> Unit,
) {
    val strings = AppStringsProvider.forLanguage(state.language)
    var showRemotePanel by rememberSaveable { mutableStateOf(true) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(LabColors.Bg)
            .displayCutoutPadding(),
    ) {
        TopLabBar(
            state = state,
            strings = strings,
            onOpenUpdate = viewModel::openUpdateDialog,
            onConnect = viewModel::connectUsb,
            onDisconnect = viewModel::disconnectUsb,
            onCloseApp = onCloseApp,
        )

        if (state.update.dialogOpen) {
            UpdateDialog(
                state = state.update,
                strings = strings,
                onDismiss = viewModel::closeUpdateDialog,
                onCheckNow = { viewModel.checkForUpdate(silent = false) },
                onDownloadInstall = viewModel::downloadAndInstallUpdate,
            )
        }

        Row(modifier = Modifier.fillMaxSize()) {
            NavigationRail(
                containerColor = LabColors.Surface,
                modifier = Modifier.fillMaxHeight(),
            ) {
                Spacer(Modifier.height(12.dp))
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.DMM,
                    onClick = { viewModel.selectTab(InstrumentTab.DMM) },
                    icon = { Icon(Icons.Default.ElectricBolt, contentDescription = strings.navDmm) },
                    label = { Text(strings.navDmm) },
                    colors = railItemColors(),
                )
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.SCOPE,
                    onClick = { viewModel.selectTab(InstrumentTab.SCOPE) },
                    icon = { Icon(Icons.AutoMirrored.Filled.ShowChart, contentDescription = strings.navScope) },
                    label = { Text(strings.navScope) },
                    colors = railItemColors(),
                )
                NavigationRailItem(
                    selected = state.selectedTab == InstrumentTab.GENERATOR,
                    onClick = { viewModel.selectTab(InstrumentTab.GENERATOR) },
                    icon = { Icon(Icons.Default.Waves, contentDescription = strings.navGen) },
                    label = { Text(strings.navGen) },
                    colors = railItemColors(),
                )
                NavigationRailItem(
                    selected = showRemotePanel,
                    onClick = { showRemotePanel = !showRemotePanel },
                    icon = { Icon(Icons.Default.SettingsRemote, contentDescription = strings.navRemote) },
                    label = { Text(strings.navRemote) },
                    colors = railItemColors(),
                )
                Spacer(Modifier.weight(1f))
                LanguageSwitcher(
                    current = state.language,
                    onSelect = viewModel::setLanguage,
                )
                Spacer(Modifier.height(10.dp))
            }

            AnimatedVisibility(visible = showRemotePanel) {
                MiniDevicePanel(
                    state = state,
                    strings = strings,
                    onKey = viewModel::sendScopeKey,
                    onScreenshot = viewModel::triggerScreenshot,
                    onOpenSettings = viewModel::openDeviceSettings,
                    onCollapse = { showRemotePanel = false },
                )
            }

            Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                when (state.selectedTab) {
                    InstrumentTab.DMM -> DmmTabletScreen(
                        state = state.dmm,
                        strings = strings,
                        onSelectFunction = viewModel::selectDmmFunction,
                        onToggleHold = viewModel::toggleHold,
                        onToggleRel = viewModel::toggleRel,
                        onToggleRange = viewModel::toggleAutoRange,
                        onToggleBuzzer = viewModel::toggleBuzzer,
                        onResetStats = viewModel::resetDmmStats,
                    )

                    InstrumentTab.SCOPE -> ScopeTabletScreen(
                        state = state.scope,
                        strings = strings,
                        onKey = viewModel::sendScopeKey,
                        onScreenshot = viewModel::triggerScreenshot,
                        onSetShowCh1 = viewModel::setScopeShowCh1,
                        onSetShowCh2 = viewModel::setScopeShowCh2,
                        onSetCh1Offset = viewModel::setScopeCh1Offset,
                        onSetCh2Offset = viewModel::setScopeCh2Offset,
                        onSetXOffset = viewModel::setScopeXOffset,
                        onSetXZoom = viewModel::setScopeXZoom,
                        onResetView = viewModel::resetScopeView,
                        onSetTrigger = viewModel::setScopeTrigger,
                        onToggleCoupling = viewModel::toggleScopeCoupling,
                        onOpenSettings = viewModel::openDeviceSettings,
                    )

                    InstrumentTab.GENERATOR -> GeneratorTabletScreen(
                        state = state.generator,
                        strings = strings,
                        onToggleRun = viewModel::setGeneratorRunning,
                        onSelectWave = viewModel::setGeneratorWave,
                        onSetFrequency = viewModel::setGeneratorFrequency,
                        onSetAmplitude = viewModel::setGeneratorAmplitude,
                        onSetDuty = viewModel::setGeneratorDuty,
                        onSetSweep = viewModel::setGeneratorSweep,
                        onSetFm = viewModel::setGeneratorFm,
                    )
                }
            }
        }
    }
}

@Composable
private fun TopLabBar(
    state: StudioUiState,
    strings: AppStrings,
    onOpenUpdate: () -> Unit,
    onConnect: () -> Unit,
    onDisconnect: () -> Unit,
    onCloseApp: () -> Unit,
) {
    Surface(
        color = LabColors.Surface,
        border = BorderStroke(1.dp, LabColors.Border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = "OPEN2C23T OSCILLOSCOPE",
                    color = LabColors.Cyan,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.8.sp,
                    maxLines = 1,
                    softWrap = false,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = RoundedCornerShape(5.dp),
                        color = LabColors.SurfaceAlt,
                        border = BorderStroke(1.dp, LabColors.Border),
                    ) {
                        Text(
                            text = "ANDROID v${BuildConfig.VERSION_NAME}",
                            color = LabColors.TextMuted,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }

                    if (state.firmwareVersion.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(5.dp),
                            color = LabColors.Green.copy(alpha = 0.14f),
                            border = BorderStroke(1.dp, LabColors.Green.copy(alpha = 0.5f)),
                        ) {
                            Text(
                                text = "FW ${state.firmwareVersion} ${state.hardwareRev}".trim(),
                                color = LabColors.Green,
                                fontSize = 10.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val hasUpdate = state.update.available != null
                OutlinedButton(
                    onClick = onOpenUpdate,
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    border = BorderStroke(1.dp, if (hasUpdate) LabColors.Green else LabColors.Border),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = if (hasUpdate) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                        contentColor = if (hasUpdate) LabColors.Green else LabColors.TextPrimary,
                    ),
                    modifier = Modifier.height(36.dp),
                ) {
                    Icon(Icons.Default.SystemUpdate, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (hasUpdate) "v${state.update.available!!.version}" else strings.updateBtn,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                    )
                }

                val (statusLabel, statusColor) = when (val c = state.connection) {
                    is UsbConnectionState.Connected -> c.deviceName to LabColors.Green
                    is UsbConnectionState.RequestingPermission -> strings.usbRequestingPermission to LabColors.Amber
                    is UsbConnectionState.Error -> c.message to LabColors.Red
                    UsbConnectionState.Disconnected -> strings.usbDisconnected to LabColors.TextMuted
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = LabColors.SurfaceAlt,
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f)),
                    modifier = Modifier.height(36.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(Icons.Default.Usb, contentDescription = null, tint = statusColor, modifier = Modifier.size(16.dp))
                        Text(
                            text = statusLabel,
                            color = statusColor,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                val connected = state.connection is UsbConnectionState.Connected
                Button(
                    onClick = if (connected) onDisconnect else onConnect,
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (connected) LabColors.Red else LabColors.Green,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier.height(36.dp),
                ) {
                    Text(
                        text = if (connected) strings.usbDisconnect else strings.usbConnect,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        maxLines = 1,
                        softWrap = false,
                    )
                }

                IconButton(
                    onClick = onCloseApp,
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = LabColors.Red.copy(alpha = 0.18f),
                        contentColor = LabColors.Red,
                    ),
                    modifier = Modifier.size(36.dp),
                ) {
                    Icon(
                        imageVector = Icons.Default.Close,
                        contentDescription = strings.closeApp,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun LanguageSwitcher(
    current: AppLanguage,
    onSelect: (AppLanguage) -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = LabColors.SurfaceAlt,
        border = BorderStroke(1.dp, LabColors.Border),
        modifier = Modifier.padding(horizontal = 10.dp),
    ) {
        Column(
            modifier = Modifier.padding(4.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            AppLanguage.entries.forEach { lang ->
                val selected = lang == current
                Surface(
                    shape = RoundedCornerShape(7.dp),
                    color = if (selected) LabColors.Cyan.copy(alpha = 0.22f) else Color.Transparent,
                    modifier = Modifier
                        .width(48.dp)
                        .clickable { onSelect(lang) },
                ) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.padding(vertical = 6.dp),
                    ) {
                        Text(
                            text = lang.badge,
                            color = if (selected) LabColors.Cyan else LabColors.TextMuted,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun UpdateDialog(
    state: com.neodeck.fnirsi2c23t.viewmodel.UpdateUiState,
    strings: AppStrings,
    onDismiss: () -> Unit,
    onCheckNow: () -> Unit,
    onDownloadInstall: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = LabColors.Surface,
        titleContentColor = LabColors.TextPrimary,
        textContentColor = LabColors.TextPrimary,
        title = {
            Text(strings.updateDialogTitle, fontWeight = FontWeight.Bold)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "v${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE})",
                    color = LabColors.TextMuted,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp,
                )
                when {
                    state.downloading -> {
                        Text(strings.updateDownloading(state.progressPct), color = LabColors.Cyan)
                        LinearProgressIndicator(
                            progress = { (state.progressPct / 100f).coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth(),
                            color = LabColors.Cyan,
                        )
                    }

                    state.checking -> {
                        Text(strings.updateChecking, color = LabColors.Cyan)
                    }

                    state.errorText != null -> {
                        Text("${strings.updateError}: ${state.errorText}", color = LabColors.Red)
                    }

                    state.available != null -> {
                        Text(
                            text = strings.updateAvailable(state.available.version),
                            color = LabColors.Green,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = state.available.apkName,
                            color = LabColors.TextMuted,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                        )
                    }

                    else -> {
                        Text(strings.updateUpToDate, color = LabColors.TextPrimary)
                    }
                }

                if (state.needsInstallPermission) {
                    Text(
                        text = strings.updatePermissionHint,
                        color = LabColors.Amber,
                        fontSize = 12.sp,
                    )
                }
            }
        },
        confirmButton = {
            if (state.available != null && !state.downloading) {
                Button(
                    onClick = onDownloadInstall,
                    colors = ButtonDefaults.buttonColors(containerColor = LabColors.Green, contentColor = Color.White),
                ) {
                    Text(strings.updateInstallNow, fontWeight = FontWeight.Bold)
                }
            } else {
                Button(
                    onClick = onCheckNow,
                    enabled = !state.checking && !state.downloading,
                    colors = ButtonDefaults.buttonColors(containerColor = LabColors.Cyan, contentColor = Color(0xFF04101A)),
                ) {
                    Text(strings.updateCheckNow, fontWeight = FontWeight.Bold)
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(strings.closeApp, color = LabColors.TextMuted)
            }
        },
    )
}

@Composable
private fun railItemColors() = NavigationRailItemDefaults.colors(
    selectedIconColor = LabColors.Cyan,
    selectedTextColor = LabColors.Cyan,
    indicatorColor = LabColors.Cyan.copy(alpha = 0.18f),
    unselectedIconColor = LabColors.TextMuted,
    unselectedTextColor = LabColors.TextMuted,
)
