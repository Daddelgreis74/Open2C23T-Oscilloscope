package com.neodeck.fnirsi2c23t

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.core.content.IntentCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ShowChart
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ElectricBolt
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Refresh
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
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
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
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.neodeck.fnirsi2c23t.i18n.AppLanguage
import com.neodeck.fnirsi2c23t.i18n.AppStrings
import com.neodeck.fnirsi2c23t.i18n.AppStringsProvider
import com.neodeck.fnirsi2c23t.printer.AndroidSystemPrinter
import com.neodeck.fnirsi2c23t.printer.PrinterConnectionState
import com.neodeck.fnirsi2c23t.protocol.InstrumentTab
import com.neodeck.fnirsi2c23t.ui.components.MiniDevicePanel
import com.neodeck.fnirsi2c23t.ui.screens.DmmTabletScreen
import com.neodeck.fnirsi2c23t.ui.screens.GeneratorTabletScreen
import com.neodeck.fnirsi2c23t.ui.screens.ScopeTabletScreen
import com.neodeck.fnirsi2c23t.ui.theme.FnirsiLabTheme
import com.neodeck.fnirsi2c23t.ui.theme.LabColors
import com.neodeck.fnirsi2c23t.usb.UsbConnectionState
import com.neodeck.fnirsi2c23t.viewmodel.PrinterUiState
import com.neodeck.fnirsi2c23t.viewmodel.StudioUiState
import com.neodeck.fnirsi2c23t.viewmodel.StudioViewModel

class MainActivity : ComponentActivity() {
    private val viewModel: StudioViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveFullscreen()
        extractUsbDevice(intent)?.let { viewModel.connectUsb(it) }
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
        setIntent(intent)
        viewModel.connectUsb(extractUsbDevice(intent))
    }

    private fun extractUsbDevice(intent: Intent?): UsbDevice? {
        if (intent == null) return null
        return try {
            IntentCompat.getParcelableExtra(intent, UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
        } catch (_: Exception) {
            null
        }
    }

    private fun applyImmersiveFullscreen() {
        try {
            WindowCompat.setDecorFitsSystemWindows(window, false)
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } catch (_: Exception) {
            // Ignore system bar controller issues on specific OEM ROMs
        }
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
    var compactRemoteSelected by rememberSaveable { mutableStateOf(false) }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(LabColors.Bg),
    ) {
        val isCompact = maxWidth < 720.dp || maxHeight < 520.dp
        val isCompactLandscape = isCompact && maxWidth >= 600.dp

        Column(
            modifier = Modifier
                .fillMaxSize()
                .then(
                    if (isCompact) {
                        Modifier.statusBarsPadding().navigationBarsPadding().displayCutoutPadding()
                    } else {
                        Modifier.displayCutoutPadding()
                    }
                ),
        ) {
            if (isCompact) {
                CompactTopBar(
                    state = state,
                    strings = strings,
                    isLandscape = isCompactLandscape,
                    onOpenUpdate = viewModel::openUpdateDialog,
                    onOpenPrinter = viewModel::openPrinterDialog,
                    onCycleLanguage = {
                        val entries = AppLanguage.entries
                        val next = entries[(entries.indexOf(state.language) + 1) % entries.size]
                        viewModel.setLanguage(next)
                    },
                    onConnect = { viewModel.connectUsb() },
                    onDisconnect = viewModel::disconnectUsb,
                    onCloseApp = onCloseApp,
                )
            } else {
                TopLabBar(
                    state = state,
                    strings = strings,
                    onOpenUpdate = viewModel::openUpdateDialog,
                    onOpenPrinter = viewModel::openPrinterDialog,
                    onConnect = { viewModel.connectUsb() },
                    onDisconnect = viewModel::disconnectUsb,
                    onCloseApp = onCloseApp,
                )
            }

            if (state.printer.dialogOpen) {
                ThermalPrinterDialog(
                    state = state.printer,
                    strings = strings,
                    onDismiss = viewModel::closePrinterDialog,
                    onRefresh = viewModel::refreshPairedPrinters,
                    onConnect = viewModel::connectPrinter,
                    onDisconnect = viewModel::disconnectPrinter,
                    onSetDensity = viewModel::setPrinterDensity,
                    onSetPaperWidth = viewModel::setPrinterPaperWidth,
                    onPrintTest = viewModel::printTestReceipt,
                    onPrintScope = viewModel::printScopeReceipt,
                    onPrintDmm = viewModel::printDmmReceipt,
                    onRenderScopePdf = viewModel::renderScopeForSystemPrint,
                    onRenderDmmPdf = viewModel::renderDmmForSystemPrint,
                )
            }

            if (state.update.dialogOpen) {
                UpdateDialog(
                    state = state.update,
                    strings = strings,
                    onDismiss = viewModel::closeUpdateDialog,
                    onCheckNow = { viewModel.checkForUpdate(silent = false) },
                    onDownloadInstall = viewModel::downloadAndInstallUpdate,
                )
            }

            if (isCompact) {
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    if (compactRemoteSelected) {
                        MiniDevicePanel(
                            state = state,
                            strings = strings,
                            onKey = viewModel::sendScopeKey,
                            onScreenshot = viewModel::triggerScreenshot,
                            onOpenSettings = viewModel::openDeviceSettings,
                            onCollapse = { compactRemoteSelected = false },
                            fullWidth = true,
                        )
                    } else {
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
                                isCompact = true,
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
                                isCompact = true,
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
                                isCompact = true,
                            )
                        }
                    }
                }

                NavigationBar(
                    containerColor = LabColors.Surface,
                    tonalElevation = 0.dp,
                ) {
                    NavigationBarItem(
                        selected = !compactRemoteSelected && state.selectedTab == InstrumentTab.DMM,
                        onClick = {
                            compactRemoteSelected = false
                            viewModel.selectTab(InstrumentTab.DMM)
                        },
                        icon = { Icon(Icons.Default.ElectricBolt, contentDescription = strings.navDmm) },
                        label = { Text(strings.navDmm, maxLines = 1) },
                        colors = navBarItemColors(),
                    )
                    NavigationBarItem(
                        selected = !compactRemoteSelected && state.selectedTab == InstrumentTab.SCOPE,
                        onClick = {
                            compactRemoteSelected = false
                            viewModel.selectTab(InstrumentTab.SCOPE)
                        },
                        icon = { Icon(Icons.AutoMirrored.Filled.ShowChart, contentDescription = strings.navScope) },
                        label = { Text(strings.navScope, maxLines = 1) },
                        colors = navBarItemColors(),
                    )
                    NavigationBarItem(
                        selected = !compactRemoteSelected && state.selectedTab == InstrumentTab.GENERATOR,
                        onClick = {
                            compactRemoteSelected = false
                            viewModel.selectTab(InstrumentTab.GENERATOR)
                        },
                        icon = { Icon(Icons.Default.Waves, contentDescription = strings.navGen) },
                        label = { Text(strings.navGen, maxLines = 1) },
                        colors = navBarItemColors(),
                    )
                    NavigationBarItem(
                        selected = compactRemoteSelected,
                        onClick = { compactRemoteSelected = true },
                        icon = { Icon(Icons.Default.SettingsRemote, contentDescription = strings.navRemote) },
                        label = { Text(strings.navRemote, maxLines = 1) },
                        colors = navBarItemColors(),
                    )
                }
            } else {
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

                    BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxHeight()) {
                        val contentCompact = maxWidth < 640.dp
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
                                isCompact = contentCompact,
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
                                isCompact = contentCompact,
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
                                isCompact = contentCompact,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CompactTopBar(
    state: StudioUiState,
    strings: AppStrings,
    isLandscape: Boolean,
    onOpenUpdate: () -> Unit,
    onOpenPrinter: () -> Unit,
    onCycleLanguage: () -> Unit,
    onConnect: () -> Unit,
    onDisconnect: () -> Unit,
    onCloseApp: () -> Unit,
) {
    val (statusLabel, statusColor) = when (val c = state.connection) {
        is UsbConnectionState.Connected -> c.deviceName to LabColors.Green
        is UsbConnectionState.RequestingPermission -> strings.usbRequestingPermission to LabColors.Amber
        is UsbConnectionState.Error -> c.message to LabColors.Red
        UsbConnectionState.Disconnected -> strings.usbDisconnected to LabColors.TextMuted
    }
    val connected = state.connection is UsbConnectionState.Connected
    val printerConnected = state.printer.connection is PrinterConnectionState.Connected
    val hasUpdate = state.update.available != null

    Surface(
        color = LabColors.Surface,
        border = BorderStroke(1.dp, LabColors.Border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        if (isLandscape) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "OPEN2C23T",
                    color = LabColors.Cyan,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.6.sp,
                    maxLines = 1,
                )
                Text(
                    text = buildString {
                        append("v${BuildConfig.VERSION_NAME}")
                        if (state.firmwareVersion.isNotEmpty()) {
                            append(" · ${state.firmwareVersion}")
                        }
                    },
                    color = if (state.firmwareVersion.isNotEmpty()) LabColors.Green else LabColors.TextMuted,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    maxLines = 1,
                )
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = LabColors.SurfaceAlt,
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f)),
                    modifier = Modifier.weight(1f).height(32.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(Icons.Default.Usb, contentDescription = null, tint = statusColor, modifier = Modifier.size(14.dp))
                        Text(
                            text = statusLabel,
                            color = statusColor,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                        )
                    }
                }
                Button(
                    onClick = if (connected) onDisconnect else onConnect,
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (connected) LabColors.Red else LabColors.Green,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier.height(32.dp),
                ) {
                    Text(
                        text = if (connected) strings.usbDisconnect else strings.usbConnect,
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp,
                        maxLines = 1,
                    )
                }
                IconButton(
                    onClick = onOpenPrinter,
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = if (printerConnected) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                        contentColor = if (printerConnected) LabColors.Green else LabColors.TextPrimary,
                    ),
                    modifier = Modifier.size(32.dp),
                ) {
                    Icon(Icons.Default.Print, contentDescription = strings.printerBtn, modifier = Modifier.size(16.dp))
                }
                IconButton(
                    onClick = onOpenUpdate,
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = if (hasUpdate) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                        contentColor = if (hasUpdate) LabColors.Green else LabColors.TextPrimary,
                    ),
                    modifier = Modifier.size(32.dp),
                ) {
                    Icon(Icons.Default.SystemUpdate, contentDescription = strings.updateBtn, modifier = Modifier.size(16.dp))
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = LabColors.SurfaceAlt,
                    border = BorderStroke(1.dp, LabColors.Border),
                    modifier = Modifier
                        .height(32.dp)
                        .clickable(onClick = onCycleLanguage),
                ) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.padding(horizontal = 8.dp),
                    ) {
                        Text(
                            text = state.language.badge,
                            color = LabColors.Cyan,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
                IconButton(
                    onClick = onCloseApp,
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = LabColors.Red.copy(alpha = 0.18f),
                        contentColor = LabColors.Red,
                    ),
                    modifier = Modifier.size(32.dp),
                ) {
                    Icon(Icons.Default.Close, contentDescription = strings.closeApp, modifier = Modifier.size(16.dp))
                }
            }
        } else {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "OPEN2C23T",
                            color = LabColors.Cyan,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.8.sp,
                            maxLines = 1,
                        )
                        Text(
                            text = buildString {
                                append("v${BuildConfig.VERSION_NAME}")
                                if (state.firmwareVersion.isNotEmpty()) {
                                    append(" · FW ${state.firmwareVersion}")
                                }
                            },
                            color = if (state.firmwareVersion.isNotEmpty()) LabColors.Green else LabColors.TextMuted,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            maxLines = 1,
                        )
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(
                            onClick = onOpenPrinter,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = if (printerConnected) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                contentColor = if (printerConnected) LabColors.Green else LabColors.TextPrimary,
                            ),
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Default.Print, contentDescription = strings.printerBtn, modifier = Modifier.size(18.dp))
                        }

                        IconButton(
                            onClick = onOpenUpdate,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = if (hasUpdate) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                contentColor = if (hasUpdate) LabColors.Green else LabColors.TextPrimary,
                            ),
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Default.SystemUpdate, contentDescription = strings.updateBtn, modifier = Modifier.size(18.dp))
                        }

                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = LabColors.SurfaceAlt,
                            border = BorderStroke(1.dp, LabColors.Border),
                            modifier = Modifier
                                .height(34.dp)
                                .clickable(onClick = onCycleLanguage),
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(horizontal = 9.dp),
                            ) {
                                Text(
                                    text = state.language.badge,
                                    color = LabColors.Cyan,
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }

                        IconButton(
                            onClick = onCloseApp,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = LabColors.Red.copy(alpha = 0.18f),
                                contentColor = LabColors.Red,
                            ),
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Default.Close, contentDescription = strings.closeApp, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = LabColors.SurfaceAlt,
                        border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f)),
                        modifier = Modifier.weight(1f).height(34.dp),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Default.Usb, contentDescription = null, tint = statusColor, modifier = Modifier.size(15.dp))
                            Text(
                                text = statusLabel,
                                color = statusColor,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                            )
                        }
                    }

                    Button(
                        onClick = if (connected) onDisconnect else onConnect,
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 0.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (connected) LabColors.Red else LabColors.Green,
                            contentColor = Color.White,
                        ),
                        modifier = Modifier.height(34.dp),
                    ) {
                        Text(
                            text = if (connected) strings.usbDisconnect else strings.usbConnect,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            maxLines = 1,
                        )
                    }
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
    onOpenPrinter: () -> Unit,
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
                val printerConnected = state.printer.connection is PrinterConnectionState.Connected
                OutlinedButton(
                    onClick = onOpenPrinter,
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    border = BorderStroke(1.dp, if (printerConnected) LabColors.Green else LabColors.Border),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = if (printerConnected) LabColors.Green.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                        contentColor = if (printerConnected) LabColors.Green else LabColors.TextPrimary,
                    ),
                    modifier = Modifier.height(36.dp),
                ) {
                    Icon(Icons.Default.Print, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = strings.printerBtn,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                    )
                }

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
private fun ThermalPrinterDialog(
    state: PrinterUiState,
    strings: AppStrings,
    onDismiss: () -> Unit,
    onRefresh: () -> Unit,
    onConnect: (String) -> Unit,
    onDisconnect: () -> Unit,
    onSetDensity: (Int) -> Unit,
    onSetPaperWidth: (Int) -> Unit,
    onPrintTest: () -> Unit,
    onPrintScope: () -> Unit,
    onPrintDmm: () -> Unit,
    onRenderScopePdf: () -> android.graphics.Bitmap,
    onRenderDmmPdf: () -> android.graphics.Bitmap,
) {
    val context = LocalContext.current
    var thermalMode by rememberSaveable { mutableStateOf(false) }
    val requiredPerms = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN)
        } else {
            emptyArray()
        }
    }
    var hasBtPermission by remember {
        mutableStateOf(
            requiredPerms.all {
                ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
            }
        )
    }
    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        hasBtPermission = requiredPerms.all { grants[it] == true }
        if (hasBtPermission) onRefresh()
    }

    val isConnected = state.connection is PrinterConnectionState.Connected

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = LabColors.Surface,
        titleContentColor = LabColors.TextPrimary,
        textContentColor = LabColors.TextPrimary,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(strings.printerDialogTitle, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                if (thermalMode) {
                    IconButton(onClick = onRefresh, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Default.Refresh, contentDescription = strings.printerRefresh, tint = LabColors.Cyan)
                    }
                }
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { thermalMode = false },
                        shape = RoundedCornerShape(6.dp),
                        border = BorderStroke(1.dp, if (!thermalMode) LabColors.Cyan else LabColors.Border),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (!thermalMode) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                            contentColor = if (!thermalMode) LabColors.Cyan else LabColors.TextMuted,
                        ),
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(strings.printerModeSystem, fontSize = 11.sp, maxLines = 1)
                    }
                    OutlinedButton(
                        onClick = { thermalMode = true },
                        shape = RoundedCornerShape(6.dp),
                        border = BorderStroke(1.dp, if (thermalMode) LabColors.Cyan else LabColors.Border),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (thermalMode) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                            contentColor = if (thermalMode) LabColors.Cyan else LabColors.TextMuted,
                        ),
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(strings.printerModeThermal, fontSize = 11.sp, maxLines = 1)
                    }
                }

                if (!thermalMode) {
                    Text(strings.printerSystemHint, color = LabColors.TextMuted, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                AndroidSystemPrinter.printBitmap(context, "Open2C23T_Scope_Report", onRenderScopePdf())
                                onDismiss()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = LabColors.Cyan, contentColor = Color(0xFF04101A)),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(strings.printerPrintScope, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = {
                                AndroidSystemPrinter.printBitmap(context, "Open2C23T_DMM_Report", onRenderDmmPdf())
                                onDismiss()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = LabColors.Green, contentColor = Color.White),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(strings.printerPrintDmm, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                } else if (!hasBtPermission) {
                    Text(strings.printerPermissionNeeded, color = LabColors.Amber, fontSize = 12.sp)
                    Button(
                        onClick = { permLauncher.launch(requiredPerms) },
                        colors = ButtonDefaults.buttonColors(containerColor = LabColors.Cyan, contentColor = Color(0xFF04101A)),
                    ) {
                        Text(strings.printerGrantPermission, fontWeight = FontWeight.Bold)
                    }
                } else {
                    val (connText, connColor) = when (val c = state.connection) {
                        is PrinterConnectionState.Connected -> "${c.deviceName} (${c.address})" to LabColors.Green
                        is PrinterConnectionState.Connecting -> c.deviceName to LabColors.Amber
                        is PrinterConnectionState.Error -> c.message to LabColors.Red
                        PrinterConnectionState.Disconnected -> "—" to LabColors.TextMuted
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = LabColors.SurfaceAlt,
                        border = BorderStroke(1.dp, connColor.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = connText,
                                color = connColor,
                                fontSize = 12.sp,
                                fontFamily = FontFamily.Monospace,
                                modifier = Modifier.weight(1f),
                            )
                            if (isConnected) {
                                TextButton(onClick = onDisconnect, contentPadding = PaddingValues(horizontal = 8.dp)) {
                                    Text(strings.printerDisconnect, color = LabColors.Red, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }

                    if (state.pairedDevices.isEmpty()) {
                        Text(strings.printerNoPaired, color = LabColors.TextMuted, fontSize = 12.sp)
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            state.pairedDevices.take(5).forEach { dev ->
                                val selected = state.connection is PrinterConnectionState.Connected &&
                                    state.connection.address == dev.address
                                OutlinedButton(
                                    onClick = { onConnect(dev.address) },
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, if (selected) LabColors.Green else LabColors.Border),
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        containerColor = if (selected) LabColors.Green.copy(alpha = 0.14f) else LabColors.SurfaceAlt,
                                        contentColor = LabColors.TextPrimary,
                                    ),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(dev.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                        Text(
                                            if (selected) "●" else strings.printerConnect,
                                            color = if (selected) LabColors.Green else LabColors.Cyan,
                                            fontSize = 11.sp,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Text(strings.printerPaperWidth, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf(384 to strings.printerWidth58, 576 to strings.printerWidth80).forEach { (wPx, lbl) ->
                            val active = state.paperWidthPx == wPx
                            OutlinedButton(
                                onClick = { onSetPaperWidth(wPx) },
                                shape = RoundedCornerShape(6.dp),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                border = BorderStroke(1.dp, if (active) LabColors.Cyan else LabColors.Border),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (active) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                    contentColor = if (active) LabColors.Cyan else LabColors.TextMuted,
                                ),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(lbl, fontSize = 11.sp, maxLines = 1)
                            }
                        }
                    }

                    Text(strings.printerDensity, color = LabColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        val labels = listOf(1 to strings.printerDensityMedium, 0 to strings.printerDensityLight, 2 to strings.printerDensityDark)
                        labels.forEach { (idx, lbl) ->
                            val active = state.density == idx
                            OutlinedButton(
                                onClick = { onSetDensity(idx) },
                                shape = RoundedCornerShape(6.dp),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                border = BorderStroke(1.dp, if (active) LabColors.Cyan else LabColors.Border),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (active) LabColors.Cyan.copy(alpha = 0.16f) else LabColors.SurfaceAlt,
                                    contentColor = if (active) LabColors.Cyan else LabColors.TextMuted,
                                ),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(lbl, fontSize = 11.sp, maxLines = 1)
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = onPrintTest,
                            enabled = isConnected && !state.printing,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, LabColors.Border),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = LabColors.SurfaceAlt,
                                contentColor = LabColors.TextPrimary,
                            ),
                        ) {
                            Text(strings.printerTestPrint, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = onPrintScope,
                            enabled = isConnected && !state.printing,
                            colors = ButtonDefaults.buttonColors(containerColor = LabColors.Cyan, contentColor = Color(0xFF04101A)),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(strings.printerPrintScope, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                        }
                        Button(
                            onClick = onPrintDmm,
                            enabled = isConnected && !state.printing,
                            colors = ButtonDefaults.buttonColors(containerColor = LabColors.Green, contentColor = Color.White),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(strings.printerPrintDmm, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                        }
                    }

                    if (!state.statusMessage.isNullOrBlank()) {
                        Text(state.statusMessage, color = LabColors.Cyan, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        },
        confirmButton = {},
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

@Composable
private fun navBarItemColors() = NavigationBarItemDefaults.colors(
    selectedIconColor = LabColors.Cyan,
    selectedTextColor = LabColors.Cyan,
    indicatorColor = LabColors.Cyan.copy(alpha = 0.18f),
    unselectedIconColor = LabColors.TextMuted,
    unselectedTextColor = LabColors.TextMuted,
)
