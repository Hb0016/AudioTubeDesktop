package com.example.audiotube

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Foreground service: keeps the app process alive while music plays in the WebView
 * and shows a notification with Prev / Play-Pause / Next / Stop buttons.
 */
class PlayerService : Service() {

    private var title = "YouTube Music"
    private var wake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = true
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW)
            )
        }
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "audiotube:playback").apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (val action = intent?.action) {
            A_TOGGLE, A_NEXT, A_PREV -> controller?.invoke(action!!)
            A_STOP -> {
                controller?.invoke(A_STOP)
                stopForeground(true)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                intent?.getStringExtra("title")?.let { if (it.isNotBlank()) title = it }
            }
        }
        val n = buildNotification()
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIF_ID, n)
        }
        return START_NOT_STICKY
    }

    private fun action(name: String): PendingIntent {
        val i = Intent(this, PlayerService::class.java).setAction(name)
        return PendingIntent.getService(
            this, name.hashCode(), i,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
    }

    private fun buildNotification(): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title.removeSuffix(" - YouTube Music"))
            .setContentText("Audio Tube")
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_media_previous, "Prev", action(A_PREV))
            .addAction(android.R.drawable.ic_media_pause, "Play/Pause", action(A_TOGGLE))
            .addAction(android.R.drawable.ic_media_next, "Next", action(A_NEXT))
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", action(A_STOP))
            .build()
    }

    override fun onDestroy() {
        running = false
        wake?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    companion object {
        const val CHANNEL = "playback"
        const val NOTIF_ID = 1
        const val A_TOGGLE = "audiotube.TOGGLE"
        const val A_NEXT = "audiotube.NEXT"
        const val A_PREV = "audiotube.PREV"
        const val A_STOP = "audiotube.STOP"

        @Volatile var running = false
        var controller: ((String) -> Unit)? = null

        fun start(ctx: Context, title: String?) {
            val i = Intent(ctx, PlayerService::class.java).putExtra("title", title)
            if (running) ctx.startService(i) else ContextCompat.startForegroundService(ctx, i)
        }
    }
}
