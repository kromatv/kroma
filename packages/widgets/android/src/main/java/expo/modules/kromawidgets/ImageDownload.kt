package expo.modules.kromawidgets

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URISyntaxException

private const val CONNECT_TIMEOUT_MS = 10_000
private const val READ_TIMEOUT_MS = 30_000
private const val MAX_IMAGE_BYTES = 16L shl 20
private const val BUFFER_BYTES = 8 shl 10
private val SCHEMES = setOf("http", "https")

internal data class RemoteImage(val url: String, val file: String, val headers: Map<String, String> = emptyMap())

private fun copyBounded(input: InputStream, output: OutputStream) {
  val buffer = ByteArray(BUFFER_BYTES)
  var total = 0L
  while (true) {
    val read = input.read(buffer)
    if (read < 0) {
      return
    }
    total += read
    if (total > MAX_IMAGE_BYTES) {
      throw IOException("the image is larger than $MAX_IMAGE_BYTES bytes")
    }
    output.write(buffer, 0, read)
  }
}

internal fun downloadImage(image: RemoteImage, target: File) {
  val uri = parseUri(image.url)
  if (uri.scheme?.lowercase() !in SCHEMES) {
    throw IOException("${image.url} is not an http(s) URL")
  }
  val connection = uri.toURL().openConnection() as? HttpURLConnection ?: throw IOException("${image.url} is not http")
  try {
    connection.connectTimeout = CONNECT_TIMEOUT_MS
    connection.readTimeout = READ_TIMEOUT_MS
    image.headers.forEach(connection::setRequestProperty)
    val status = connection.responseCode
    if (status !in 200..299) {
      throw IOException("${image.url} answered $status")
    }
    connection.inputStream.use { input -> writeAtomically(target) { copyBounded(input, it) } }
  } finally {
    connection.disconnect()
  }
}

private fun parseUri(text: String): URI =
  try {
    URI(text)
  } catch (error: URISyntaxException) {
    throw IOException("$text is not a URL", error)
  }
