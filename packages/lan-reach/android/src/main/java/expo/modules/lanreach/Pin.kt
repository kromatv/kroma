package expo.modules.lanreach

import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSession
import javax.net.ssl.X509TrustManager

private const val KEY_PREFIX = "sha256//"

class OtherKey : CodedException("ERR_OTHER_KEY", "The device showed another key", null)

internal fun keyOf(certificate: X509Certificate): String {
  val digest = MessageDigest.getInstance("SHA-256").digest(certificate.publicKey.encoded)
  return KEY_PREFIX + Base64.encodeToString(digest, Base64.NO_WRAP)
}

internal class Pin(private val expected: String?) : X509TrustManager {
  @Volatile var seen: String? = null
  @Volatile var refused = false

  fun context(): SSLContext =
    SSLContext.getInstance("TLSv1.2").apply { init(null, arrayOf(this@Pin), SecureRandom()) }

  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {
    throw CertificateException("Not a server")
  }

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
    val shown = keyOf(chain.firstOrNull() ?: throw CertificateException("No certificate"))
    seen = shown
    if (expected != null && shown != expected) {
      refused = true
      throw CertificateException("The device showed another key")
    }
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()

  fun holds(session: SSLSession): Boolean {
    val certificate = runCatching { session.peerCertificates.firstOrNull() }.getOrNull()
    val shown = (certificate as? X509Certificate)?.let(::keyOf) ?: return false
    return shown == (expected ?: seen)
  }
}
