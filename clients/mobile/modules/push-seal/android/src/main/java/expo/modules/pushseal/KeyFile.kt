package expo.modules.pushseal

import android.content.Context
import android.util.AtomicFile
import androidx.core.util.readText
import androidx.core.util.writeText
import java.io.File

private fun keyFile(context: Context) = AtomicFile(File(context.noBackupFilesDir, "push-keys.json"))

internal fun readKeys(context: Context): String? =
  keyFile(context).takeIf { it.baseFile.isFile }?.readText()

internal fun writeKeys(context: Context, text: String) = keyFile(context).writeText(text)
