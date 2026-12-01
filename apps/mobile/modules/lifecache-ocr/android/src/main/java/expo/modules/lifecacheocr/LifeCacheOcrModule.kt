package expo.modules.lifecacheocr

import android.content.Context
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** On-device text recognition for screenshots (ML Kit, bundled model). Nothing leaves the phone. */
class LifeCacheOcrModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  override fun definition() = ModuleDefinition {
    Name("LifeCacheOcr")

    /** The text in an image at a file:// or content:// URI, line by line, top to bottom. */
    AsyncFunction("recognize") { uri: String ->
      val image = InputImage.fromFilePath(context, Uri.parse(uri))
      // AsyncFunction bodies run off the main thread, so waiting here is fine.
      val result = Tasks.await(recognizer.process(image))
      val lines = result.textBlocks
        .flatMap { it.lines }
        .sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
      mapOf(
        "lines" to lines.map { it.text },
        "confidence" to if (lines.isEmpty()) 0.0 else lines.map { (it.confidence ?: 1f).toDouble() }.average(),
      )
    }
  }
}
