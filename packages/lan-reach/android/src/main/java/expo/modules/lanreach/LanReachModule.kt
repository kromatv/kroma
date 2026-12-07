package expo.modules.lanreach

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class Closed : Exception("The conversation is closed")

class Asked : Record {
  @Field var url: String = ""

  @Field var method: String = "GET"

  @Field var headers: Map<String, String> = emptyMap()

  @Field var body: String? = null

  @Field var key: String? = null

  @Field var withinMs: Int = 4_000
}

/**
 * What a KROMA app can do to a device on its own network that a page cannot:
 * hold a WebSocket to a service that sits behind a certificate the television
 * signed for itself, held to the key that certificate carries, send a
 * Wake-on-LAN packet, and make an HTTPS request that trusts the key a device's
 * certificate carries.
 *
 * It knows no television. How each make is spoken to is written once, in
 * TypeScript, on top of these.
 */
class LanReachModule : Module() {
  private val sockets = ConcurrentHashMap<Int, PinnedSocket>()
  private val last = AtomicInteger()

  override fun definition() = ModuleDefinition {
    Name("LanReach")

    AsyncFunction("open") { url: String, key: String? ->
      val socket = PinnedSocket(url, key).apply { open() }
      val handle = last.incrementAndGet().also { sockets[it] = socket }
      mapOf("socket" to handle, "key" to socket.key.orEmpty())
    }

    AsyncFunction("send") { socket: Int, text: String -> find(socket).send(text) }

    AsyncFunction("receive") { socket: Int, withinMs: Int -> find(socket).receive(withinMs) }

    AsyncFunction("close") { socket: Int -> sockets.remove(socket)?.close() }

    AsyncFunction("magic") { mac: String -> MagicPacket(mac).broadcast() }

    AsyncFunction("request") { asked: Asked ->
      val answer =
        PinnedRequest(asked.url, asked.method, asked.headers, asked.body, asked.key)
          .send(asked.withinMs)
      mapOf("status" to answer.status, "body" to answer.body, "key" to answer.key)
    }
  }

  private fun find(socket: Int): PinnedSocket = sockets[socket] ?: throw Closed()
}
