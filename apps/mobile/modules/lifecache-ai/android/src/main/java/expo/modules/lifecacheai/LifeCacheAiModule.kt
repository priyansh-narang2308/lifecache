package expo.modules.lifecacheai

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import kotlin.concurrent.thread

/**
 * LifeCache's on-device AI on Android: voice notes are transcribed by the phone's own
 * on-device recogniser (Android 13+). Nothing leaves the phone.
 */
class LifeCacheAiModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LifeCacheAi")

    AsyncFunction("transcribe") { uri: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
      ) {
        promise.reject(CodedException("ERR_SPEECH_UNAVAILABLE", "On-device speech recognition needs Android 13 or later.", null))
        return@AsyncFunction
      }
      // Decoding is slow: do it off the main thread, then recognise on it (SpeechRecognizer requires it).
      thread {
        try {
          val audio = decodeToPcm(Uri.parse(uri))
          Handler(Looper.getMainLooper()).post { recognize(audio, promise) }
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_AUDIO_UNREADABLE", "Couldn't read the audio: ${e.message}", e))
        }
      }
    }
  }

  private class Pcm(val file: File, val sampleRate: Int, val channels: Int)

  /** Decode any audio Android can play (m4a, mp3, opus…) to 16-bit PCM in a temporary file. */
  private fun decodeToPcm(uri: Uri): Pcm {
    val extractor = MediaExtractor()
    extractor.setDataSource(context, uri, null)
    val track = (0 until extractor.trackCount).first {
      extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
    }
    extractor.selectTrack(track)
    val format = extractor.getTrackFormat(track)
    val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
    codec.configure(format, null, null, 0)
    codec.start()

    val out = File.createTempFile("lifecache-voice", ".pcm", context.cacheDir)
    var sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    FileOutputStream(out).use { stream ->
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      while (true) {
        if (!inputDone) {
          val index = codec.dequeueInputBuffer(10_000)
          if (index >= 0) {
            val size = extractor.readSampleData(codec.getInputBuffer(index)!!, 0)
            if (size < 0) {
              codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val index = codec.dequeueOutputBuffer(info, 10_000)
        if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          sampleRate = codec.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          channels = codec.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        } else if (index >= 0) {
          val buffer = codec.getOutputBuffer(index)!!
          val bytes = ByteArray(info.size)
          buffer.get(bytes)
          stream.write(bytes)
          codec.releaseOutputBuffer(index, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
        }
      }
    }
    codec.stop()
    codec.release()
    extractor.release()
    return Pcm(out, sampleRate, channels)
  }

  private fun recognize(audio: Pcm, promise: Promise) {
    val recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
    val source = ParcelFileDescriptor.open(audio.file, ParcelFileDescriptor.MODE_READ_ONLY)
    val finish = {
      recognizer.destroy()
      source.close()
      audio.file.delete()
    }
    recognizer.setRecognitionListener(object : RecognitionListener {
      override fun onResults(results: Bundle) {
        val text = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
        val confidence = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)?.firstOrNull() ?: 0f
        finish()
        promise.resolve(mapOf("text" to text, "confidence" to confidence.toDouble()))
      }

      override fun onError(error: Int) {
        finish()
        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
          promise.resolve(mapOf("text" to "", "confidence" to 0.0))
        } else {
          promise.reject(CodedException("ERR_SPEECH_FAILED", "Speech recognition failed (error $error).", null))
        }
      }

      override fun onReadyForSpeech(params: Bundle?) {}
      override fun onBeginningOfSpeech() {}
      override fun onRmsChanged(rmsdB: Float) {}
      override fun onBufferReceived(buffer: ByteArray?) {}
      override fun onEndOfSpeech() {}
      override fun onPartialResults(partialResults: Bundle?) {}
      override fun onEvent(eventType: Int, params: Bundle?) {}
    })
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, source)
      .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
      .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, audio.sampleRate)
      .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, audio.channels)
      .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
    recognizer.startListening(intent)
  }
}
