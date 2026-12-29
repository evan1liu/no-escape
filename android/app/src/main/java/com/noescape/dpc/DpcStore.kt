package com.noescape.dpc

import android.content.Context
import android.content.SharedPreferences

interface PreferenceStore {
    var serverUrl: String?
    var deviceToken: String?
    var deviceId: String?
    var cachedPolicyJson: String?
    var hiddenPackages: Set<String>
    var appliedRestrictions: Set<String>
    var lastSyncAtMs: Long
    var lastSyncError: String?
    var lastPrivateDnsMode: String

    val isConfigured: Boolean
        get() = !serverUrl.isNullOrBlank() && !deviceToken.isNullOrBlank()

    fun loadCachedPolicy(): AndroidPolicy? = PolicyParser.parse(cachedPolicyJson)
}

/**
 * Direct-Boot-aware SharedPreferences store using device-protected storage so
 * BootReceiver can enforce cached lockdown state during LOCKED_BOOT_COMPLETED
 * before the user enters their lockscreen PIN.
 */
class DeviceProtectedPrefsStore(context: Context) : PreferenceStore {

    private val prefs: SharedPreferences = context
        .applicationContext
        .createDeviceProtectedStorageContext()
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    override var serverUrl: String?
        get() = prefs.getString(KEY_SERVER_URL, null)
        set(value) = prefs.edit().putString(KEY_SERVER_URL, value?.trim()?.ifEmpty { null }).apply()

    override var deviceToken: String?
        get() = prefs.getString(KEY_DEVICE_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_TOKEN, value?.trim()?.ifEmpty { null }).apply()

    override var deviceId: String?
        get() = prefs.getString(KEY_DEVICE_ID, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_ID, value?.trim()?.ifEmpty { null }).apply()

    override var cachedPolicyJson: String?
        get() = prefs.getString(KEY_CACHED_POLICY, null)
        set(value) = prefs.edit().putString(KEY_CACHED_POLICY, value).apply()

    override var hiddenPackages: Set<String>
        get() = prefs.getStringSet(KEY_HIDDEN_PACKAGES, emptySet())?.toSet() ?: emptySet()
        set(value) = prefs.edit().putStringSet(KEY_HIDDEN_PACKAGES, value.toSet()).apply()

    override var appliedRestrictions: Set<String>
        get() = prefs.getStringSet(KEY_APPLIED_RESTRICTIONS, emptySet())?.toSet() ?: emptySet()
        set(value) = prefs.edit().putStringSet(KEY_APPLIED_RESTRICTIONS, value.toSet()).apply()

    override var lastSyncAtMs: Long
        get() = prefs.getLong(KEY_LAST_SYNC_AT, 0L)
        set(value) = prefs.edit().putLong(KEY_LAST_SYNC_AT, value).apply()

    override var lastSyncError: String?
        get() = prefs.getString(KEY_LAST_SYNC_ERROR, null)
        set(value) = prefs.edit().putString(KEY_LAST_SYNC_ERROR, value).apply()

    override var lastPrivateDnsMode: String
        get() = prefs.getString(KEY_PRIVATE_DNS_MODE, "off") ?: "off"
        set(value) = prefs.edit().putString(KEY_PRIVATE_DNS_MODE, value).apply()

    companion object {
        private const val PREFS_NAME = "no_escape_dpc_prefs"
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_CACHED_POLICY = "cached_policy_json"
        private const val KEY_HIDDEN_PACKAGES = "hidden_packages"
        private const val KEY_APPLIED_RESTRICTIONS = "applied_restrictions"
        private const val KEY_LAST_SYNC_AT = "last_sync_at_ms"
        private const val KEY_LAST_SYNC_ERROR = "last_sync_error"
        private const val KEY_PRIVATE_DNS_MODE = "private_dns_mode"
    }
}
