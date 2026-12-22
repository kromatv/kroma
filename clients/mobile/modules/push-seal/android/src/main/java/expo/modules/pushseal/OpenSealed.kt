package expo.modules.pushseal

import org.json.JSONArray
import org.json.JSONObject
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlin.io.encoding.Base64

private const val VERSION = "v1"
private const val NONCE_BYTES = 12
private const val TAG_BITS = 128

private val base64url = Base64.UrlSafe.withPadding(Base64.PaddingOption.ABSENT)

/** The notification inside `sealed`, opened with whichever of `keys` (the JSON list `@kromatv/seal`
 * keeps) it names, or null when none of them opens it. */
internal fun openSealed(sealed: String, keys: String): JSONObject? =
  runCatching {
    val (version, id, box) = sealed.split('.')
    require(version == VERSION)
    JSONObject(decrypt(base64url.decode(box), keyNamed(id, JSONArray(keys)), "$version.$id"))
  }.getOrNull()

private fun keyNamed(id: String, keys: JSONArray): ByteArray {
  val kept = (0 until keys.length()).map(keys::getJSONObject).first { it.getString("id") == id }
  return base64url.decode(kept.getString("key"))
}

private fun decrypt(box: ByteArray, key: ByteArray, bound: String): String {
  val cipher = Cipher.getInstance("AES/GCM/NoPadding")
  val nonce = GCMParameterSpec(TAG_BITS, box, 0, NONCE_BYTES)
  cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), nonce)
  cipher.updateAAD(bound.toByteArray())
  return String(cipher.doFinal(box, NONCE_BYTES, box.size - NONCE_BYTES))
}
