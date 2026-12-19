package com.adamsbrain.autonomous

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val prefs = context.getSharedPreferences(AdamServerForegroundService.PREFS_NAME, Context.MODE_PRIVATE)
            val autoStart = prefs.getBoolean(AdamServerForegroundService.KEY_AUTO_START_BOOT, true)
            if (autoStart) {
                val serviceIntent = Intent(context, AdamServerForegroundService::class.java).apply {
                    this.action = AdamServerForegroundService.ACTION_START_SERVER
                }
                ContextCompat.startForegroundService(context, serviceIntent)
            }
        }
    }
}
