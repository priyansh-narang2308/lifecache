package expo.modules.lifecacheandroid

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * What only Android lets an app read, for LifeCache to turn into evidence on the phone:
 * app usage (UsageStatsManager → packages/engine/src/importers/app-usage.ts) and the
 * notification log (NotificationLog.kt → importers/notifications.ts). Nothing leaves the phone.
 */
class LifeCacheAndroidModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** The event types the session builder reads; everything else is left out. */
  private val wanted = setOf(
    UsageEvents.Event.ACTIVITY_RESUMED,
    UsageEvents.Event.ACTIVITY_PAUSED,
    UsageEvents.Event.ACTIVITY_STOPPED,
    UsageEvents.Event.SCREEN_NON_INTERACTIVE,
    UsageEvents.Event.DEVICE_SHUTDOWN,
  )

  override fun definition() = ModuleDefinition {
    Name("LifeCacheAndroid")

    /** Whether the user has turned on Usage access for LifeCache. */
    Function("hasUsageAccess") {
      val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      } else {
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      }
      mode == AppOpsManager.MODE_ALLOWED
    }

    /** Settings → Usage access, opened at LifeCache where the phone supports it. */
    Function("openUsageSettings") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        .setData(Uri.parse("package:${context.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
      } catch (e: Exception) {
        // Some phones only open the list, not LifeCache's own page.
        context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    /** LifeCache's App info page, where Android 13+ hides "Allow restricted settings" (⋮ menu). */
    Function("openAppInfo") {
      context.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
          .setData(Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    /**
     * Events between two times (ms since 1970), app names for the packages in them,
     * and packages that aren't apps someone used (launchers, system UI, LifeCache).
     */
    AsyncFunction("queryUsage") { start: Double, end: Double ->
      val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val usage = manager.queryEvents(start.toLong(), end.toLong())
      val events = mutableListOf<Map<String, Any>>()
      val packages = mutableSetOf<String>()
      val event = UsageEvents.Event()
      while (usage.hasNextEvent()) {
        usage.getNextEvent(event)
        if (event.eventType !in wanted) continue
        events.add(mapOf("packageName" to event.packageName, "type" to event.eventType, "time" to event.timeStamp.toDouble()))
        packages.add(event.packageName)
      }
      mapOf("events" to events, "labels" to labels(packages), "ignore" to ignored())
    }

    /** Whether the user has turned on Notification access for LifeCache's listener. */
    Function("hasNotificationAccess") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    /** Settings → Notification access, opened at LifeCache's listener where the phone supports it. */
    Function("openNotificationSettings") {
      val component = ComponentName(context, LifeCacheNotificationListener::class.java)
      val detail = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component.flattenToString())
      } else {
        null
      }
      val list = Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
      try {
        context.startActivity((detail ?: list).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: Exception) {
        context.startActivity(list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    /** Notifications logged after a time (ms since 1970), with app names and packages to ignore. */
    AsyncFunction("queryNotifications") { since: Double ->
      val logged = NotificationStore.readSince(context, since.toLong())
      val packages = logged.mapNotNull { it["packageName"] as? String }.toSet()
      mapOf("notifications" to logged, "labels" to labels(packages), "ignore" to ignored())
    }

    /** Delete the notification log. */
    Function("clearNotifications") {
      NotificationStore.clear(context)
    }
  }

  private fun labels(packages: Set<String>): Map<String, String> {
    val pm = context.packageManager
    return packages.mapNotNull { name ->
      try {
        name to pm.getApplicationLabel(pm.getApplicationInfo(name, 0)).toString()
      } catch (e: PackageManager.NameNotFoundException) {
        null // not visible to LifeCache: the session builder falls back to the package name
      }
    }.toMap()
  }

  private fun ignored(): List<String> {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val launchers = context.packageManager
      .queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)
      .map { it.activityInfo.packageName }
    return launchers + listOf("com.android.systemui", context.packageName)
  }
}
