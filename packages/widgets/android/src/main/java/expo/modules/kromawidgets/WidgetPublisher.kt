package expo.modules.kromawidgets

import java.io.File

private val PUBLISHING = Any()

internal class WidgetPublisher(
  private val files: WidgetFiles,
  private val download: (RemoteImage, File) -> Unit = ::downloadImage,
) {
  fun publish(kind: String, json: String, images: List<RemoteImage>): List<RemoteImage> {
    require(isKind(kind)) { "$kind is not a widget kind" }
    require(decodeWidgetData(json).kind == kind) { "the data is not for $kind" }
    val targets = images.associateWith { requireNotNull(files.image(it.file)) { "${it.file} is not a file name" } }
    synchronized(PUBLISHING) {
      val failed = targets.filterNot { (image, target) -> target.exists() || fetched(image, target) }.keys.toList()
      files.write(kind, json)
      files.sweepImages()
      return failed
    }
  }

  fun clear() {
    synchronized(PUBLISHING) { files.clear() }
  }

  private fun fetched(image: RemoteImage, target: File): Boolean = runCatching { download(image, target) }.isSuccess
}
