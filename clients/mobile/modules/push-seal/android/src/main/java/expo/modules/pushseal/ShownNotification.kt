package expo.modules.pushseal

import org.json.JSONObject

private const val APP_NAME = "KROMA"

/** What Firebase would have put in the push had `notification` come in the clear: the words and the
 * picture where Android's own fields are, the rest as the text the app reads on a tap. With no
 * notification to show, the app's name and [unopened]. */
internal fun shownFields(notification: JSONObject?, unopened: String): Map<String, String> {
  val sent = notification ?: JSONObject().put("body", unopened)
  val category = sent.textOrNull("category")
  return mapOf(
    "gcm.n.e" to "1",
    "gcm.n.title" to (sent.textOrNull("title") ?: APP_NAME),
    "gcm.n.body" to sent.textOrNull("body"),
    "gcm.n.image" to sent.textOrNull("imageUrl"),
    "categoryId" to category,
    "category" to category,
    "subject" to sent.textOrNull("subject"),
    "link" to sent.textOrNull("link"),
    "actions" to sent.textOrNull("actions"),
  ).mapNotNull { (name, text) -> text?.let { name to it } }.toMap()
}

private fun JSONObject.textOrNull(name: String): String? = opt(name)?.toString()
