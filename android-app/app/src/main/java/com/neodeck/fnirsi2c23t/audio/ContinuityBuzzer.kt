package com.neodeck.fnirsi2c23t.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.sin

/**
 * Low-latency continuity tone generator driven by instant $BEEP,1 / $BEEP,0 events.
 */
class ContinuityBuzzer {
    private var track: AudioTrack? = null
    @Volatile
    private var playing = false

    @Synchronized
    fun setActive(active: Boolean) {
        if (active == playing) return
        if (active) {
            start()
        } else {
            stop()
        }
    }

    private fun start() {
        try {
            val sampleRate = 24000
            val freqHz = 2700.0
            val samplesPerCycle = (sampleRate / freqHz).toInt().coerceAtLeast(8)
            val totalSamples = samplesPerCycle * 40
            val pcm = ShortArray(totalSamples) { i ->
                (sin(2.0 * PI * i / samplesPerCycle) * 14000.0).toInt().toShort()
            }
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
            ).coerceAtLeast(pcm.size * 2)

            val audioTrack = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(minBuf)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()

            audioTrack.write(pcm, 0, pcm.size)
            audioTrack.setLoopPoints(0, pcm.size, -1)
            audioTrack.play()
            track = audioTrack
            playing = true
        } catch (_: Throwable) {
            playing = false
        }
    }

    @Synchronized
    fun stop() {
        playing = false
        try {
            track?.stop()
            track?.release()
        } catch (_: Throwable) {
            // Ignore audio teardown exceptions
        } finally {
            track = null
        }
    }
}
