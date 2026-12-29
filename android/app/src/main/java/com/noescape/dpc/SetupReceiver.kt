package com.noescape.dpc

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

sealed class ConfigResult {
    data object Configured : ConfigResult()
    data object RejectedLocked : ConfigResult()
    data object RejectedAlreadyConfigured : ConfigResult()
    data class InvalidInput(val reason: String) : ConfigResult()
}

class SetupConfigurator(private val store: PreferenceStore) {

    fun configure(
        serverUrl: String?,
        deviceToken: String?,
        deviceId: String? = null,
        nowMs: Long = System.currentTimeMillis(),
        forceFromProvisioning: Boolean = false,
    ): ConfigResult {
        val cached = store.loadCachedPolicy()
        if (cached != null && cached.isEffectivelyLocked(nowMs)) {
            return ConfigResult.RejectedLocked
        }

        if (store.isConfigured && !forceFromProvisioning) {
            return ConfigResult.RejectedAlreadyConfigured
        }

        val normalizedUrl = PolicyClient.normalizeServerUrl(serverUrl.orEmpty())
        val trimmedToken = deviceToken?.trim().orEmpty()

        if (normalizedUrl.isEmpty() || !isValidHttpUrl(normalizedUrl)) {
            return ConfigResult.InvalidInput("Valid server_url is required")
        }
        if (trimmedToken.length < 16) {
            return ConfigResult.InvalidInput("Valid device_token is required")
        }

        store.serverUrl = normalizedUrl
        store.deviceToken = trimmedToken
        if (!deviceId.isNullOrBlank()) {
            store.deviceId = deviceId.trim()
        }
        store.lastSyncError = null
        return ConfigResult.Configured
    }

    private fun isValidHttpUrl(url: String): Boolean {
        val lower = url.lowercase()
        if (!lower.startsWith("https://") && !lower.startsWith("http://")) return false
        val hostPart = url.substringAfter("://").substringBefore("/")
        return hostPart.isNotBlank() && !hostPart.contains(" ")
    }
}

class SetupReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_CONFIGURE) return

        val serverUrl = intent.getStringExtra(EXTRA_SERVER_URL)
        val deviceToken = intent.getStringExtra(EXTRA_DEVICE_TOKEN)
        val deviceId = intent.getStringExtra(EXTRA_DEVICE_ID)

        val store = DeviceProtectedPrefsStore(context)
        val result = SetupConfigurator(store).configure(
            serverUrl = serverUrl,
            deviceToken = deviceToken,
            deviceId = deviceId,
        )

        when (result) {
            is ConfigResult.Configured -> {
                Log.i(TAG, "Configured No Escape DPC for ${store.serverUrl}")
                val backend = AndroidPolicyBackend(context)
                if (backend.isDeviceOwner()) {
                    backend.setUninstallBlocked(backend.selfPackageName, true)
                }
                SyncScheduler.ensurePeriodicSync(context)
                SyncScheduler.triggerImmediateSync(context)
                context.sendBroadcast(
                    Intent(PolicySyncWorker.ACTION_STATUS_UPDATED).setPackage(context.packageName),
                )
                setResultSafe(Activity.RESULT_OK, "configured")
            }

            is ConfigResult.RejectedLocked -> {
                Log.w(TAG, "Rejected CONFIGURE broadcast: device is currently locked")
                setResultSafe(Activity.RESULT_CANCELED, "rejected_locked")
            }

            is ConfigResult.RejectedAlreadyConfigured -> {
                Log.w(TAG, "Rejected CONFIGURE broadcast: device is already configured")
                setResultSafe(Activity.RESULT_CANCELED, "rejected_already_configured")
            }

            is ConfigResult.InvalidInput -> {
                Log.w(TAG, "Rejected CONFIGURE broadcast: ${result.reason}")
                setResultSafe(Activity.RESULT_CANCELED, "invalid_input: ${result.reason}")
            }
        }
    }

    private fun setResultSafe(code: Int, data: String) {
        if (isOrderedBroadcast) {
            resultCode = code
            resultData = data
        }
    }

    companion object {
        private const val TAG = "SetupReceiver"
        const val ACTION_CONFIGURE = "com.noescape.dpc.CONFIGURE"
        const val EXTRA_SERVER_URL = "server_url"
        const val EXTRA_DEVICE_TOKEN = "device_token"
        const val EXTRA_DEVICE_ID = "device_id"
    }
}
