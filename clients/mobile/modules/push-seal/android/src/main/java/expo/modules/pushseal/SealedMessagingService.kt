package expo.modules.pushseal

import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

private const val DEFAULT_CHANNEL = "default"

/** Opens a sealed push and hands it to Expo as the clear one it stands for. */
class SealedMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val sealed = remoteMessage.data["sealed"]
    super.onMessageReceived(if (sealed == null) remoteMessage else opened(remoteMessage, sealed))
  }

  private fun opened(message: RemoteMessage, sealed: String): RemoteMessage {
    val notification = readKeys(this)?.let { openSealed(sealed, it) }
    val fields = shownFields(notification, getString(R.string.push_unopened))
    val extras = message.toIntent().extras ?: return message
    extras.remove("sealed")
    fields.forEach(extras::putString)
    extras.putString("gcm.n.android_channel_id", channelOf(fields["category"]))
    return RemoteMessage(extras)
  }

  private fun channelOf(category: String?): String {
    val channel = category?.let { NotificationManagerCompat.from(this).getNotificationChannel(it) }
    return channel?.id ?: DEFAULT_CHANNEL
  }
}
