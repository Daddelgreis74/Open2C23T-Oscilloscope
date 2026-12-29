package com.neodeck.fnirsi2c23t.usb

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import com.hoho.android.usbserial.driver.CdcAcmSerialDriver
import com.hoho.android.usbserial.driver.ProbeTable
import com.hoho.android.usbserial.driver.UsbSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import com.neodeck.fnirsi2c23t.protocol.OpenScopeProtocol
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.IOException
import java.nio.charset.StandardCharsets

sealed interface UsbConnectionState {
    data object Disconnected : UsbConnectionState
    data class RequestingPermission(val deviceName: String) : UsbConnectionState
    data class Connected(val deviceName: String) : UsbConnectionState
    data class Error(val message: String) : UsbConnectionState
}

/**
 * Android 8 (API 26) -> Android 16 (API 36) USB-C OTG CDC-ACM serial manager for FNIRSI 2C23T.
 */
class UsbSerialClient(
    private val context: Context,
    private val onStateChanged: (UsbConnectionState) -> Unit,
    private val onLineReceived: (String) -> Unit,
) {
    private val usbManager = context.getSystemService(Context.USB_SERVICE) as UsbManager
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private var serialPort: UsbSerialPort? = null
    private var readJob: Job? = null
    private var writeJob: Job? = null
    private var txChannel: Channel<String>? = null
    private var receiverRegistered = false

    private val customProber: UsbSerialProber by lazy {
        val table = ProbeTable().apply {
            addProduct(
                OpenScopeProtocol.USB_VID,
                OpenScopeProtocol.USB_PID,
                CdcAcmSerialDriver::class.java,
            )
        }
        UsbSerialProber(table)
    }

    private val usbReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            try {
                when (intent.action) {
                    ACTION_USB_PERMISSION -> {
                        val device = IntentCompat.getParcelableExtra(
                            intent,
                            UsbManager.EXTRA_DEVICE,
                            UsbDevice::class.java,
                        )
                        val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
                        if (granted && device != null) {
                            openDriverForDevice(device)
                        } else {
                            onStateChanged(UsbConnectionState.Error("USB permission denied"))
                        }
                    }

                    UsbManager.ACTION_USB_DEVICE_ATTACHED -> {
                        val device = IntentCompat.getParcelableExtra(
                            intent,
                            UsbManager.EXTRA_DEVICE,
                            UsbDevice::class.java,
                        )
                        connectBestDevice(device)
                    }

                    UsbManager.ACTION_USB_DEVICE_DETACHED -> {
                        val device = IntentCompat.getParcelableExtra(
                            intent,
                            UsbManager.EXTRA_DEVICE,
                            UsbDevice::class.java,
                        )
                        if (device == null || serialPort?.driver?.device?.deviceId == device.deviceId) {
                            disconnect()
                        }
                    }
                }
            } catch (e: Exception) {
                onStateChanged(UsbConnectionState.Error(e.message ?: "USB event error"))
            }
        }
    }

    fun register() {
        if (receiverRegistered) return
        try {
            val filter = IntentFilter().apply {
                addAction(ACTION_USB_PERMISSION)
                addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
                addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
            }
            ContextCompat.registerReceiver(
                context,
                usbReceiver,
                filter,
                ContextCompat.RECEIVER_NOT_EXPORTED,
            )
            receiverRegistered = true
        } catch (e: Exception) {
            onStateChanged(UsbConnectionState.Error(e.message ?: "USB receiver error"))
        }
    }

    fun unregister() {
        disconnect()
        if (receiverRegistered) {
            try {
                context.unregisterReceiver(usbReceiver)
            } catch (_: Exception) {
                // Already unregistered
            }
            receiverRegistered = false
        }
        scope.cancel()
    }

    fun connectBestDevice(preferredDevice: UsbDevice? = null) {
        try {
            val drivers = findAllDrivers()
            val target = (preferredDevice?.let { pref ->
                drivers.firstOrNull { it.device.deviceId == pref.deviceId }
            }) ?: drivers.firstOrNull {
                it.device.vendorId == OpenScopeProtocol.USB_VID &&
                    it.device.productId == OpenScopeProtocol.USB_PID
            } ?: drivers.firstOrNull()

            if (target == null) {
                onStateChanged(UsbConnectionState.Disconnected)
                return
            }

            val device = target.device
            if (!usbManager.hasPermission(device)) {
                onStateChanged(UsbConnectionState.RequestingPermission(formatDeviceLabel(device)))
                val permIntent = Intent(ACTION_USB_PERMISSION).setPackage(context.packageName)
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
                } else {
                    PendingIntent.FLAG_UPDATE_CURRENT
                }
                val pi = PendingIntent.getBroadcast(context, 0, permIntent, flags)
                usbManager.requestPermission(device, pi)
                return
            }

            openDriverForDevice(device)
        } catch (e: Exception) {
            onStateChanged(UsbConnectionState.Error(e.message ?: "USB connect error"))
        }
    }

    private fun findAllDrivers(): List<UsbSerialDriver> {
        val custom = try {
            customProber.findAllDrivers(usbManager)
        } catch (_: Exception) {
            emptyList()
        }
        if (custom.isNotEmpty()) return custom
        return try {
            UsbSerialProber.getDefaultProber().findAllDrivers(usbManager)
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun openDriverForDevice(device: UsbDevice) {
        disconnect()
        val driver = try {
            customProber.probeDevice(device)
                ?: UsbSerialProber.getDefaultProber().probeDevice(device)
        } catch (e: Exception) {
            onStateChanged(UsbConnectionState.Error(e.message ?: "USB probe failed"))
            return
        } ?: run {
            onStateChanged(UsbConnectionState.Error("No CDC-ACM driver for ${formatDeviceLabel(device)}"))
            return
        }

        val connection = try {
            usbManager.openDevice(device)
        } catch (e: Exception) {
            onStateChanged(UsbConnectionState.Error(e.message ?: "Unable to open USB device"))
            return
        } ?: run {
            onStateChanged(UsbConnectionState.Error("Unable to open USB device"))
            return
        }

        val port = driver.ports.firstOrNull() ?: run {
            try {
                connection.close()
            } catch (_: Exception) {
            }
            onStateChanged(UsbConnectionState.Error("No serial port exposed on USB device"))
            return
        }

        try {
            port.open(connection)
            port.setParameters(
                OpenScopeProtocol.BAUD_RATE,
                8,
                UsbSerialPort.STOPBITS_1,
                UsbSerialPort.PARITY_NONE,
            )
            try {
                port.dtr = true
            } catch (_: Exception) {
            }
            try {
                port.rts = true
            } catch (_: Exception) {
            }
            serialPort = port
            onStateChanged(UsbConnectionState.Connected(formatDeviceLabel(device)))
            startWriteLoop(port)
            startReadLoop(port)
            sendCommand("VER?")
            sendCommand("DMM:?")
        } catch (e: Exception) {
            try {
                port.close()
            } catch (_: Exception) {
            }
            onStateChanged(UsbConnectionState.Error(e.message ?: "USB serial open failed"))
        }
    }

    private fun startWriteLoop(port: UsbSerialPort) {
        writeJob?.cancel()
        txChannel?.close()
        val channel = Channel<String>(
            capacity = 32,
            onBufferOverflow = BufferOverflow.DROP_OLDEST,
        )
        txChannel = channel
        writeJob = scope.launch {
            try {
                for (command in channel) {
                    val payload = (command + "\n").toByteArray(StandardCharsets.US_ASCII)
                    port.write(payload, 300)
                }
            } catch (_: Exception) {
                if (isActive) {
                    disconnect()
                }
            }
        }
    }

    private fun startReadLoop(port: UsbSerialPort) {
        readJob?.cancel()
        readJob = scope.launch {
            val buf = ByteArray(1024)
            val lineBuf = StringBuilder(256)
            while (isActive) {
                try {
                    val count = port.read(buf, 50)
                    if (count > 0) {
                        val chunk = String(buf, 0, count, StandardCharsets.US_ASCII)
                        for (ch in chunk) {
                            if (ch == '\n' || ch == '\r') {
                                if (lineBuf.isNotEmpty()) {
                                    val line = lineBuf.toString()
                                    lineBuf.setLength(0)
                                    onLineReceived(line)
                                }
                            } else if (lineBuf.length < 2048) {
                                lineBuf.append(ch)
                            }
                        }
                    }
                } catch (_: Exception) {
                    if (isActive) {
                        disconnect()
                    }
                    break
                }
            }
        }
    }

    fun sendCommand(command: String) {
        val trimmed = command.trim()
        if (trimmed.isEmpty()) return
        txChannel?.trySend(trimmed)
    }

    fun disconnect() {
        readJob?.cancel()
        readJob = null
        txChannel?.close()
        txChannel = null
        writeJob?.cancel()
        writeJob = null
        val port = serialPort
        serialPort = null
        if (port != null) {
            try {
                port.close()
            } catch (_: Exception) {
            }
        }
        onStateChanged(UsbConnectionState.Disconnected)
    }

    private fun formatDeviceLabel(device: UsbDevice): String {
        return if (device.vendorId == OpenScopeProtocol.USB_VID &&
            device.productId == OpenScopeProtocol.USB_PID
        ) {
            "2C23T USB-C"
        } else {
            device.productName?.takeIf { it.isNotBlank() } ?: device.deviceName
        }
    }

    companion object {
        private const val ACTION_USB_PERMISSION = "com.neodeck.fnirsi2c23t.USB_PERMISSION"
    }
}
