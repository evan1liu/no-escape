package com.noescape.dpc

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_LOCKED_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }

        Log.i(TAG, "Received $action — re-applying cached lockdown policy")
        val store = DeviceProtectedPrefsStore(context)
        val backend = AndroidPolicyBackend(context)
        val enforcer = LockdownEnforcer(backend, store)

        if (backend.isDeviceOwner() && store.isConfigured) {
            backend.setUninstallBlocked(backend.selfPackageName, true)
        }
        enforcer.enforceCached()

        if (action == Intent.ACTION_LOCKED_BOOT_COMPLETED) {
            // Direct Boot: credential-encrypted storage is still locked; schedule alarm fallback
            if (store.isConfigured) {
                SyncScheduler.scheduleNextAlarm(context, 30L)
            }
        } else {
            SyncScheduler.ensurePeriodicSync(context)
            if (store.isConfigured) {
                SyncScheduler.triggerImmediateSync(context)
            }
        }
    }

    companion object {
        private const val TAG = "BootReceiver"
    }
}
