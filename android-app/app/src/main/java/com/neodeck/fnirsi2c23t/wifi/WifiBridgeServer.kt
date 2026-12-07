package com.neodeck.fnirsi2c23t.wifi

import android.os.Build
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.IOException
import java.io.OutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets

sealed interface WifiBridgeState {
    data object Off : WifiBridgeState
    data object WifiDisabled : WifiBridgeState
    data class WaitingForPc(val localIp: String, val port: Int) : WifiBridgeState
    data class Connected(val localIp: String, val peerIp: String) : WifiBridgeState
    data class Error(val message: String) : WifiBridgeState
}

object WifiBridgeProtocol {
    const val TCP_PORT = 2323
    const val DISCOVERY_UDP_PORT = 23230
    const val BEACON_PREFIX = "FNIRSI-2C23T-BRIDGE"

    fun buildBeacon(ip: String, port: Int = TCP_PORT, deviceName: String): String {
        val cleanName = deviceName
            .replace(',', ' ')
            .replace('\r', ' ')
            .replace('\n', ' ')
            .trim()
            .ifEmpty { "Android Tablet" }
        return "$BEACON_PREFIX,$ip,$port,$cleanName"
    }
}

private data class NetworkEndpoints(
    val localIp: String?,
    val broadcastAddresses: List<InetAddress>,
)

/**
 * Zero-config WLAN TCP gateway + UDP auto-discovery beacon:
 * forwards live 2C23T USB-C telemetry lines from the tablet to Windows Studio,
 * and relays PC commands (MODE:, KEY:, GEN:, SHOT, VER?) back to the 2C23T.
 */
class WifiBridgeServer(
    private val onStateChanged: (WifiBridgeState) -> Unit,
    private val onCommandFromPc: (String) -> Unit,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private var acceptJob: Job? = null
    private var beaconJob: Job? = null
    private var writerJob: Job? = null
    private var serverSocket: ServerSocket? = null
    @Volatile
    private var clientSocket: Socket? = null
    @Volatile
    private var txChannel: Channel<String>? = null
    @Volatile
    private var activeRequested = false

    fun start() {
        val net = detectNetworkEndpoints()
        val ip = net.localIp
        if (ip == null) {
            onStateChanged(WifiBridgeState.WifiDisabled)
            return
        }

        if (acceptJob?.isActive == true) return
        activeRequested = true

        beaconJob?.cancel()
        beaconJob = scope.launch {
            runBeaconLoop(ip, net.broadcastAddresses)
        }

        acceptJob = scope.launch {
            try {
                val srv = ServerSocket(WifiBridgeProtocol.TCP_PORT).apply {
                    reuseAddress = true
                }
                serverSocket = srv
                while (isActive && activeRequested) {
                    val activeIp = detectNetworkEndpoints().localIp ?: ip
                    onStateChanged(WifiBridgeState.WaitingForPc(activeIp, WifiBridgeProtocol.TCP_PORT))

                    val sock = srv.accept()
                    sock.tcpNoDelay = true
                    clientSocket = sock
                    val out = sock.getOutputStream()
                    val channel = Channel<String>(
                        capacity = 64,
                        onBufferOverflow = BufferOverflow.DROP_OLDEST,
                    )
                    txChannel = channel
                    writerJob = scope.launch {
                        runWriterLoop(channel, out)
                    }
                    val peerIp = sock.inetAddress?.hostAddress ?: "PC"
                    onStateChanged(WifiBridgeState.Connected(activeIp, peerIp))

                    try {
                        readCommandsLoop(sock)
                    } catch (_: IOException) {
                        // Client disconnected
                    } finally {
                        closeClientSocket()
                    }
                }
            } catch (e: IOException) {
                if (activeRequested) {
                    activeRequested = false
                    beaconJob?.cancel()
                    beaconJob = null
                    onStateChanged(WifiBridgeState.Error(e.message ?: "WLAN TCP error"))
                }
            } finally {
                closeSockets()
            }
        }
    }

    private suspend fun runBeaconLoop(initialIp: String, initialBroadcasts: List<InetAddress>) {
        val deviceLabel = Build.MODEL.orEmpty().ifBlank { "Android Tablet" }
        while (scope.isActive && activeRequested) {
            try {
                val net = detectNetworkEndpoints()
                val ip = net.localIp ?: initialIp
                val targets = (net.broadcastAddresses + initialBroadcasts + InetAddress.getByName("255.255.255.255"))
                    .distinct()
                val payload = WifiBridgeProtocol.buildBeacon(ip, WifiBridgeProtocol.TCP_PORT, deviceLabel)
                    .toByteArray(StandardCharsets.UTF_8)

                DatagramSocket().use { udp ->
                    udp.broadcast = true
                    for (addr in targets) {
                        try {
                            val packet = DatagramPacket(
                                payload,
                                payload.size,
                                addr,
                                WifiBridgeProtocol.DISCOVERY_UDP_PORT,
                            )
                            udp.send(packet)
                        } catch (_: IOException) {
                        }
                    }
                }
            } catch (_: IOException) {
            }
            delay(1500)
        }
    }

    private fun readCommandsLoop(socket: Socket) {
        val input = socket.getInputStream()
        val buf = ByteArray(512)
        val lineBuf = StringBuilder(128)
        while (activeRequested && !socket.isClosed) {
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

    private suspend fun runWriterLoop(channel: Channel<String>, out: OutputStream) {
        try {
            for (msg in channel) {
                val bytes = (msg + "\r\n").toByteArray(StandardCharsets.US_ASCII)
                out.write(bytes)
                out.flush()
            }
        } catch (_: IOException) {
            closeClientSocket()
        }
    }

    fun forwardTelemetryLine(line: String) {
        val trimmed = line.trim()
        if (trimmed.isEmpty()) return
        txChannel?.trySend(trimmed)
    }

    fun stop() {
        activeRequested = false
        beaconJob?.cancel()
        beaconJob = null
        acceptJob?.cancel()
        acceptJob = null
        closeSockets()
        onStateChanged(WifiBridgeState.Off)
    }

    fun close() {
        stop()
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
        val ch = txChannel
        txChannel = null
        ch?.close()
        writerJob?.cancel()
        writerJob = null
        try {
            clientSocket?.close()
        } catch (_: IOException) {
        }
        clientSocket = null
    }

    private fun detectNetworkEndpoints(): NetworkEndpoints {
        var foundIp: String? = null
        val broadcasts = mutableListOf<InetAddress>()
        try {
            val ifaces = NetworkInterface.getNetworkInterfaces()
            while (ifaces != null && ifaces.hasMoreElements()) {
                val iface = ifaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                for (ifAddr in iface.interfaceAddresses) {
                    val addr = ifAddr.address
                    if (addr is Inet4Address && !addr.isLoopbackAddress && addr.isSiteLocalAddress) {
                        if (foundIp == null || iface.name.startsWith("wlan", ignoreCase = true)) {
                            foundIp = addr.hostAddress
                        }
                        ifAddr.broadcast?.let { broadcasts.add(it) }
                    }
                }
            }
        } catch (_: Exception) {
        }
        return NetworkEndpoints(localIp = foundIp, broadcastAddresses = broadcasts.distinct())
    }
}
