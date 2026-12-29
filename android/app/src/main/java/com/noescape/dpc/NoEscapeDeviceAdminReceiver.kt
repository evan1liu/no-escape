package com.noescape.dpc

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PersistableBundle
import android.util.Log

class NoEscapeDeviceAdminReceiver : DeviceAdminReceiver() {

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        Log.i(TAG, "Device Owner provisioning complete")

        val extras = extractProvisioningExtras(intent)
        val serverUrl = extras?.getString(SetupReceiver.EXTRA_SERVER_URL)
        val deviceToken = extras?.getString(SetupReceiver.EXTRA_DEVICE_TOKEN)
        val deviceId = extras?.getString(SetupReceiver.EXTRA_DEVICE_ID)

        val store = DeviceProtectedPrefsStore(context)
        if (!serverUrl.isNullOrBlank() && !deviceToken.isNullOrBlank()) {
            val res = SetupConfigurator(store).configure(
                serverUrl = serverUrl,
                deviceToken = deviceToken,
                deviceId = deviceId,
                forceFromProvisioning = true,
            )
            Log.i(TAG, "Provisioning extras configuration result: $res")
        }

        val backend = AndroidPolicyBackend(context)
        if (backend.isDeviceOwner()) {
            backend.setUninstallBlocked(backend.selfPackageName, true)
        }

        SyncScheduler.ensurePeriodicSync(context)
        SyncScheduler.triggerImmediateSync(context)

        val launch = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        try {
            context.startActivity(launch)
        } catch (e: Exception) {
            Log.w(TAG, "Could not launch MainActivity after provisioning: ${e.message}")
        }
    }

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.i(TAG, "Device admin enabled")
        SyncScheduler.ensurePeriodicSync(context)
        val store = DeviceProtectedPrefsStore(context)
        if (store.isConfigured) {
            SyncScheduler.triggerImmediateSync(context)
        }
    }

    @Suppress("DEPRECATION")
    private fun extractProvisioningExtras(intent: Intent): PersistableBundle? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(
                DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE,
                PersistableBundle::class.java,
            )
        } else {
            intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
        }
    }

    companion object {
        private const val TAG = "NoEscapeAdminReceiver"

        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, NoEscapeDeviceAdminReceiver::class.java)
    }
}
