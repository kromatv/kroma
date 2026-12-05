package expo.modules.lanreach

import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSession
import javax.net.ssl.X509TrustManager

private const val ANSWER_MAX = 1 shl 20
private const val KEY_PREFIX = "sha256//"
private val METHODS = setOf("GET", "PUT", "POST", "DELETE")

class OtherKey : Exception("The device showed another key")

class NotAMethod : Exception("Not a method a request may use")

class TooLong : Exception("The answer is longer than a request may read")

/** What a device answered, with the key its certificate carries. */
class Answer(val status: Int, val body: String, val key: String)

internal fun keyOf(certificate: X509Certificate): String {
  val digest = MessageDigest.getInstance("SHA-256").digest(certificate.publicKey.encoded)
  return KEY_PREFIX + Base64.encodeToString(digest, Base64.NO_WRAP)
}

/**
 * One HTTPS request to a device on the local network, which trusts the key the
 * device's certificate carries rather than any authority: a device on a home
 * network signs its own certificate. With a key given, a device that shows
 * another is refused before anything is sent. With none, any key is accepted
 * and the answer reports it, so the caller can pin it from then on.
 */
class PinnedRequest(
  url: String,
  private val method: String,
  private val body: String?,
  private val key: String?,
) {
  private val address = URL(url)
  private val pin = Pin(key)

  fun send(withinMs: Int): Answer {
    if (address.protocol != "https" || !onLocalNetwork(address.host)) {
      throw NotOnThisNetwork()
    }
    if (method !in METHODS) {
      throw NotAMethod()
    }
    val connection = open(withinMs)
    try {
      write(connection)
      val status = connection.responseCode
      val stream = if (status >= 400) connection.errorStream else connection.inputStream
      return Answer(status, read(stream), pin.seen ?: throw NoAnswer())
    } catch (e: Exception) {
      throw if (pin.refused) OtherKey() else e
    } finally {
      connection.disconnect()
    }
  }

  private fun open(withinMs: Int): HttpsURLConnection {
    val connection = address.openConnection() as HttpsURLConnection
    connection.sslSocketFactory =
      SSLContext.getInstance("TLS").apply { init(null, arrayOf(pin), SecureRandom()) }.socketFactory
    connection.hostnameVerifier = AnyName
    connection.connectTimeout = withinMs
    connection.readTimeout = withinMs
    connection.instanceFollowRedirects = false
    connection.useCaches = false
    connection.setRequestProperty("Connection", "close")
    connection.requestMethod = method
    return connection
  }

  private fun write(connection: HttpsURLConnection) {
    val bytes = body?.toByteArray() ?: return
    connection.doOutput = true
    connection.setRequestProperty("Content-Type", "application/json")
    connection.setFixedLengthStreamingMode(bytes.size)
    connection.outputStream.use { it.write(bytes) }
  }

  private fun read(stream: InputStream?): String {
    val answer = ByteArrayOutputStream()
    stream?.use {
      val chunk = ByteArray(8192)
      while (true) {
        val count = it.read(chunk)
        if (count < 0) {
          break
        }
        answer.write(chunk, 0, count)
        if (answer.size() > ANSWER_MAX) {
          throw TooLong()
        }
      }
    }
    return answer.toString("UTF-8")
  }
}

private object AnyName : HostnameVerifier {
  override fun verify(hostname: String?, session: SSLSession?) = true
}

private class Pin(private val expected: String?) : X509TrustManager {
  @Volatile var seen: String? = null
  @Volatile var refused = false

  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) = Unit

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
    val shown = keyOf(chain.firstOrNull() ?: throw CertificateException("No certificate"))
    seen = shown
    if (expected != null && shown != expected) {
      refused = true
      throw CertificateException("The device showed another key")
    }
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}
