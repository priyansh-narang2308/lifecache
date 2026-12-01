package expo.modules.lifecacheandroid

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.io.File

/**
 * The notification log: one JSON line per notification, in LifeCache's private files.
 * The listener service writes it while LifeCache may be closed; the app reads what is
 * new on its next sync. Kept to the last MAX_LINES notifications.
 */
object NotificationStore {
  private const val FILE = "lifecache-notifications.jsonl"
  private const val MAX_LINES = 3000
  private const val TEXT_CHARS = 200

  private fun file(context: Context) = File(context.filesDir, FILE)

  @Synchronized
  fun append(context: Context, sbn: StatusBarNotification) {
    val n = sbn.notification
    // Ongoing ones (music, navigation, downloads) and group summaries say nothing new.
    if (n.flags and Notification.FLAG_ONGOING_EVENT != 0) return
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    if (sbn.packageName == context.packageName) return
    val extras = n.extras
    val line = JSONObject()
      .put("key", sbn.key)
      .put("packageName", sbn.packageName)
      .put("postTime", sbn.postTime.toDouble())
      .put("title", extras.getCharSequence(Notification.EXTRA_TITLE)?.toString())
      .put("text", extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.take(TEXT_CHARS))
      .put("category", n.category)
    val target = file(context)
    target.appendText(line.toString() + "\n")
    trim(target)
  }

  /** Notifications posted after `since` (ms since 1970), oldest first. */
  @Synchronized
  fun readSince(context: Context, since: Long): List<Map<String, Any?>> {
    val target = file(context)
    if (!target.exists()) return emptyList()
    return target.readLines().mapNotNull { text ->
      val json = runCatching { JSONObject(text) }.getOrNull() ?: return@mapNotNull null
      val postTime = json.optDouble("postTime")
      if (postTime.toLong() <= since) return@mapNotNull null
      mapOf(
        "key" to json.optString("key"),
        "packageName" to json.optString("packageName"),
        "postTime" to postTime,
        "title" to json.optString("title").takeIf { json.has("title") && !json.isNull("title") },
        "text" to json.optString("text").takeIf { json.has("text") && !json.isNull("text") },
        "category" to json.optString("category").takeIf { json.has("category") && !json.isNull("category") },
      )
    }
  }

  /** Delete the log (when the source is disconnected). */
  @Synchronized
  fun clear(context: Context) {
    file(context).delete()
  }

  private fun trim(target: File) {
    val lines = target.readLines()
    if (lines.size > MAX_LINES + MAX_LINES / 10) target.writeText(lines.takeLast(MAX_LINES).joinToString("\n", postfix = "\n"))
  }
}

/** Android calls this for every notification once the user grants Notification access. */
class LifeCacheNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    runCatching { NotificationStore.append(applicationContext, sbn) }
  }
}
