package expo.modules.kromawidgets

import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.nio.file.Files

private val FILE_NAME = Regex("^[A-Za-z0-9_-][A-Za-z0-9._-]*$")

internal fun isFileName(name: String): Boolean = FILE_NAME.matches(name)

internal fun writeAtomically(target: File, write: (OutputStream) -> Unit) {
  val folder = target.parentFile ?: throw IOException("${target.path} has no folder")
  folder.mkdirs()
  val partial = File(folder, ".${target.name}.part")
  try {
    partial.outputStream().use(write)
    if (!partial.renameTo(target)) {
      throw IOException("could not move ${partial.name} onto ${target.name}")
    }
  } finally {
    Files.deleteIfExists(partial.toPath())
  }
}

private fun strings(value: Any?): List<String> =
  when (value) {
    is String -> listOf(value)
    is Map<*, *> -> value.values.flatMap(::strings)
    is List<*> -> value.flatMap(::strings)
    else -> emptyList()
  }

internal class WidgetFiles(filesDir: File) {
  private val root = File(filesDir, "widgets")
  private val dataFolder = File(root, "data")
  private val imagesFolder = File(root, "images")

  fun image(name: String): File? = if (isFileName(name)) File(imagesFolder, name) else null

  fun read(kind: String): WidgetData? {
    val file = File(dataFolder, "$kind.json").takeIf { isKind(kind) && it.isFile } ?: return null
    return runCatching { decodeWidgetData(file.readText()) }.getOrNull()
  }

  fun write(kind: String, json: String) {
    writeAtomically(File(dataFolder, "$kind.json")) { it.write(json.toByteArray()) }
  }

  fun sweepImages() {
    val named = dataFiles().flatMap(::namesIn).toSet()
    imagesFolder.listFiles().orEmpty().filter { it.name !in named }.forEach { it.delete() }
  }

  fun clear() {
    listOf(dataFolder, imagesFolder).flatMap { it.listFiles().orEmpty().toList() }.forEach { it.delete() }
  }

  private fun namesIn(file: File): List<String> =
    runCatching { strings(plain(JSONObject(file.readText()))) }.getOrDefault(emptyList())

  private fun dataFiles(): List<File> = dataFolder.listFiles { file -> file.name.endsWith(".json") }.orEmpty().toList()
}
