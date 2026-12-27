package com.neodeck.fnirsi2c23t.printer

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.OutputStream
import java.util.UUID

data class ThermalPrinterDevice(
    val name: String,
    val address: String,
)

sealed class PrinterConnectionState {
    data object Disconnected : PrinterConnectionState()
    data class Connecting(val deviceName: String) : PrinterConnectionState()
    data class Connected(val deviceName: String, val address: String) : PrinterConnectionState()
    data class Error(val message: String) : PrinterConnectionState()
}

class BluetoothThermalPrinter(private val context: Context) {
    companion object {
        val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        private const val CHUNK_SIZE = 512
        private const val CHUNK_DELAY_MS = 25L
    }

    private val bluetoothAdapter: BluetoothAdapter? by lazy {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        manager?.adapter
    }

    private val _connectionState = MutableStateFlow<PrinterConnectionState>(PrinterConnectionState.Disconnected)
    val connectionState: StateFlow<PrinterConnectionState> = _connectionState.asStateFlow()

    private var activeSocket: BluetoothSocket? = null
    private var outputStream: OutputStream? = null

    @SuppressLint("MissingPermission")
    fun loadBondedDevices(): List<ThermalPrinterDevice> {
        return try {
            bluetoothAdapter?.bondedDevices?.map {
                val devName = try {
                    it.name ?: it.address
                } catch (_: SecurityException) {
                    it.address
                }
                ThermalPrinterDevice(name = devName, address = it.address)
            }?.sortedBy { it.name.lowercase() } ?: emptyList()
        } catch (_: SecurityException) {
            emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    @SuppressLint("MissingPermission")
    suspend fun connect(address: String): Boolean = withContext(Dispatchers.IO) {
        val adapter = bluetoothAdapter ?: run {
            _connectionState.value = PrinterConnectionState.Error("Bluetooth unavailable")
            return@withContext false
        }

        disconnect()

        val device = try {
            adapter.getRemoteDevice(address)
        } catch (e: Exception) {
            _connectionState.value = PrinterConnectionState.Error("Device not found: ${e.message}")
            return@withContext false
        }

        val devName = try {
            device.name ?: address
        } catch (_: SecurityException) {
            address
        }
        _connectionState.value = PrinterConnectionState.Connecting(devName)

        try {
            if (adapter.isDiscovering) {
                adapter.cancelDiscovery()
            }
        } catch (_: SecurityException) {
        }

        try {
            val socket = device.createRfcommSocketToServiceRecord(SPP_UUID)
            socket.connect()
            activeSocket = socket
            outputStream = socket.outputStream
            _connectionState.value = PrinterConnectionState.Connected(devName, address)
            true
        } catch (e: Exception) {
            try {
                val m = device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                val fallbackSocket = m.invoke(device, 1) as BluetoothSocket
                fallbackSocket.connect()
                activeSocket = fallbackSocket
                outputStream = fallbackSocket.outputStream
                _connectionState.value = PrinterConnectionState.Connected(devName, address)
                true
            } catch (e2: Exception) {
                disconnect()
                _connectionState.value = PrinterConnectionState.Error("Connection failed: ${e2.message ?: e.message}")
                false
            }
        }
    }

    suspend fun disconnect() = withContext(Dispatchers.IO) {
        try {
            outputStream?.flush()
            outputStream?.close()
            activeSocket?.close()
        } catch (_: Exception) {
        } finally {
            outputStream = null
            activeSocket = null
            _connectionState.value = PrinterConnectionState.Disconnected
        }
    }

    suspend fun sendBytes(bytes: ByteArray): Result<Unit> = withContext(Dispatchers.IO) {
        val stream = outputStream ?: return@withContext Result.failure(
            IllegalStateException("Printer not connected")
        )
        try {
            var offset = 0
            while (offset < bytes.size) {
                val chunkSize = (bytes.size - offset).coerceAtMost(CHUNK_SIZE)
                stream.write(bytes, offset, chunkSize)
                stream.flush()
                offset += chunkSize
                if (offset < bytes.size) {
                    delay(CHUNK_DELAY_MS)
                }
            }
            Result.success(Unit)
        } catch (e: Exception) {
            disconnect()
            Result.failure(e)
        }
    }
}
