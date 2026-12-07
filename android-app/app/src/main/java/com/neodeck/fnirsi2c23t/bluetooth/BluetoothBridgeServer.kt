package com.neodeck.fnirsi2c23t.bluetooth

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothServerSocket
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.IOException
import java.io.OutputStream
import java.nio.charset.StandardCharsets
import java.util.UUID

sealed interface BluetoothBridgeState {
    data object Off : BluetoothBridgeState
    data object BluetoothDisabled : BluetoothBridgeState
    data object MissingPermission : BluetoothBridgeState
    data object Unsupported : BluetoothBridgeState
    data object WaitingForPc : BluetoothBridgeState
    data class Connected(val peerName: String) : BluetoothBridgeState
    data class Error(val message: String) : BluetoothBridgeState
}

/**
 * Classic Bluetooth SPP (RFCOMM) gateway:
 * forwards live 2C23T telemetry lines from the tablet to a paired Windows PC,
 * and relays PC commands (MODE:, KEY:, GEN:, SHOT, VER?) back to the 2C23T.
 */
class BluetoothBridgeServer(
    private val context: Context,
    private val onStateChanged: (BluetoothBridgeState) -> Unit,
    private val onCommandFromPc: (String) -> Unit,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val adapter: BluetoothAdapter? =
        context.getSystemService(BluetoothManager::class.java)?.adapter

    private var acceptJob: Job? = null
    private var serverSocket: BluetoothServerSocket? = null
    @Volatile
    private var clientSocket: BluetoothSocket? = null
    @Volatile
    private var clientOut: OutputStream? = null
    @Volatile
    private var activeRequested = false
    private var receiverRegistered = false

    private val stateReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            if (intent.action == BluetoothAdapter.ACTION_STATE_CHANGED) {
                val state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)
                if (state == BluetoothAdapter.STATE_OFF || state == BluetoothAdapter.STATE_TURNING_OFF) {
                    if (activeRequested) {
                        closeSockets()
                        acceptJob?.cancel()
                        acceptJob = null
                        activeRequested = false
                        onStateChanged(BluetoothBridgeState.BluetoothDisabled)
                    }
                }
            }
        }
    }

    fun register() {
        if (receiverRegistered) return
        ContextCompat.registerReceiver(
            context,
            stateReceiver,
            IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        receiverRegistered = true
    }

    fun isBluetoothAvailable(): Boolean = adapter != null

    fun isBluetoothEnabled(): Boolean = adapter?.isEnabled == true

    fun hasConnectPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.BLUETOOTH_CONNECT,
        ) == PackageManager.PERMISSION_GRANTED
    }

    @SuppressLint("MissingPermission")
    fun start() {
        val bt = adapter ?: run {
            onStateChanged(BluetoothBridgeState.Unsupported)
            return
        }
        if (!hasConnectPermission()) {
            onStateChanged(BluetoothBridgeState.MissingPermission)
            return
        }
        if (!bt.isEnabled) {
            onStateChanged(BluetoothBridgeState.BluetoothDisabled)
            return
        }

        if (acceptJob?.isActive == true) return
        activeRequested = true
        acceptJob = scope.launch {
            while (isActive && activeRequested) {
                var srv: BluetoothServerSocket? = null
                try {
                    srv = bt.listenUsingRfcommWithServiceRecord(SERVICE_NAME, SPP_UUID)
                    serverSocket = srv
                    onStateChanged(BluetoothBridgeState.WaitingForPc)

                    val sock = srv.accept()
                    try {
                        srv.close()
                    } catch (_: IOException) {
                    }
                    serverSocket = null

                    clientSocket = sock
                    clientOut = sock.outputStream
                    val peer = runCatching { sock.remoteDevice?.name }.getOrNull()
                        ?.takeIf { it.isNotBlank() } ?: "PC"
                    onStateChanged(BluetoothBridgeState.Connected(peer))

                    readCommandsLoop(sock)
                } catch (e: IOException) {
                    if (activeRequested && !bt.isEnabled) {
                        activeRequested = false
                        onStateChanged(BluetoothBridgeState.BluetoothDisabled)
                        break
                    }
                    if (!activeRequested) break
                } catch (se: SecurityException) {
                    activeRequested = false
                    onStateChanged(BluetoothBridgeState.MissingPermission)
                    break
                } finally {
                    closeClientSocket()
                    try {
                        srv?.close()
                    } catch (_: IOException) {
                    }
                    serverSocket = null
                }
            }
        }
    }

    private fun readCommandsLoop(socket: BluetoothSocket) {
        val input = socket.inputStream
        val buf = ByteArray(512)
        val lineBuf = StringBuilder(128)
        while (activeRequested) {
            val count = input.read(buf)
            if (count <= 0) break
            val chunk = String(buf, 0, count, StandardCharsets.US_ASCII)
            for (ch in chunk) {
                if (ch == '\n' || ch == '\r') {
                    if (lineBuf.isNotEmpty()) {
                        val cmd = lineBuf.toString().trim()
                        lineBuf.setLength(0)
                        if (cmd.isNotEmpty()) {
                            onCommandFromPc(cmd)
                        }
                    }
                } else if (lineBuf.length < 256) {
                    lineBuf.append(ch)
                }
            }
        }
    }

    fun forwardTelemetryLine(line: String) {
        val out = clientOut ?: return
        scope.launch {
            try {
                synchronized(this@BluetoothBridgeServer) {
                    val activeOut = clientOut ?: return@synchronized
                    val bytes = (line.trim() + "\r\n").toByteArray(StandardCharsets.US_ASCII)
                    activeOut.write(bytes)
                    activeOut.flush()
                }
            } catch (_: IOException) {
                closeClientSocket()
            }
        }
    }

    fun stop() {
        activeRequested = false
        acceptJob?.cancel()
        acceptJob = null
        closeSockets()
        onStateChanged(BluetoothBridgeState.Off)
    }

    fun unregister() {
        stop()
        if (receiverRegistered) {
            try {
                context.unregisterReceiver(stateReceiver)
            } catch (_: IllegalArgumentException) {
            }
            receiverRegistered = false
        }
        scope.cancel()
    }

    private fun closeSockets() {
        closeClientSocket()
        try {
            serverSocket?.close()
        } catch (_: IOException) {
        }
        serverSocket = null
    }

    @Synchronized
    private fun closeClientSocket() {
        clientOut = null
        try {
            clientSocket?.close()
        } catch (_: IOException) {
        }
        clientSocket = null
    }

    companion object {
        private const val SERVICE_NAME = "FNIRSI 2C23T Bridge"
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }
}
