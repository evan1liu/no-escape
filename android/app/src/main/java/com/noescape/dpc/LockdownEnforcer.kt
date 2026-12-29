package com.noescape.dpc

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.UserManager
import android.util.Log

interface PolicyBackend {
    val selfPackageName: String
    fun isDeviceOwner(): Boolean
    fun getDefaultLauncherPackage(): String?
    fun setApplicationHidden(packageName: String, hidden: Boolean): Boolean
    fun setGlobalPrivateDnsSpecifiedHost(host: String): Boolean
    fun setGlobalPrivateDnsOpportunistic(): Boolean
    fun addUserRestriction(restriction: String)
    fun clearUserRestriction(restriction: String)
    fun setUninstallBlocked(packageName: String, blocked: Boolean)
}

class AndroidPolicyBackend(private val context: Context) : PolicyBackend {

    private val appContext = context.applicationContext
    private val dpm: DevicePolicyManager =
        appContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val admin: ComponentName = NoEscapeDeviceAdminReceiver.getComponentName(appContext)

    override val selfPackageName: String
        get() = appContext.packageName

    override fun isDeviceOwner(): Boolean =
        try {
            dpm.isDeviceOwnerApp(selfPackageName)
        } catch (_: Exception) {
            false
        }

    override fun getDefaultLauncherPackage(): String? =
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = appContext.packageManager.resolveActivity(
                homeIntent,
                PackageManager.MATCH_DEFAULT_ONLY,
            )
            resolved?.activityInfo?.packageName
        } catch (_: Exception) {
            null
        }

    override fun setApplicationHidden(packageName: String, hidden: Boolean): Boolean =
        try {
            dpm.setApplicationHidden(admin, packageName, hidden)
        } catch (e: Exception) {
            Log.w(TAG, "setApplicationHidden($packageName, $hidden) failed: ${e.message}")
            false
        }

    override fun setGlobalPrivateDnsSpecifiedHost(host: String): Boolean =
        try {
            dpm.setGlobalPrivateDnsModeSpecifiedHost(admin, host) ==
                DevicePolicyManager.PRIVATE_DNS_SET_NO_ERROR
        } catch (e: Exception) {
            Log.w(TAG, "setGlobalPrivateDnsModeSpecifiedHost($host) failed: ${e.message}")
            false
        }

    override fun setGlobalPrivateDnsOpportunistic(): Boolean =
        try {
            dpm.setGlobalPrivateDnsModeOpportunistic(admin) ==
                DevicePolicyManager.PRIVATE_DNS_SET_NO_ERROR
        } catch (e: Exception) {
            Log.w(TAG, "setGlobalPrivateDnsModeOpportunistic failed: ${e.message}")
            false
        }

    override fun addUserRestriction(restriction: String) {
        try {
            dpm.addUserRestriction(admin, restriction)
        } catch (e: Exception) {
            Log.w(TAG, "addUserRestriction($restriction) failed: ${e.message}")
        }
    }

    override fun clearUserRestriction(restriction: String) {
        try {
            dpm.clearUserRestriction(admin, restriction)
        } catch (e: Exception) {
            Log.w(TAG, "clearUserRestriction($restriction) failed: ${e.message}")
        }
    }

    override fun setUninstallBlocked(packageName: String, blocked: Boolean) {
        try {
            dpm.setUninstallBlocked(admin, packageName, blocked)
        } catch (e: Exception) {
            Log.w(TAG, "setUninstallBlocked($packageName, $blocked) failed: ${e.message}")
        }
    }

    companion object {
        private const val TAG = "AndroidPolicyBackend"
    }
}

data class EnforcementReport(
    val deviceOwnerActive: Boolean,
    val effectiveLocked: Boolean,
    val hiddenPackages: Set<String>,
    val privateDnsMode: String,
    val activeRestrictions: Set<String>,
    val uninstallBlocked: Boolean,
)

class LockdownEnforcer(
    private val backend: PolicyBackend,
    private val store: PreferenceStore,
) {

    fun isProtectedPackage(packageName: String): Boolean {
        val normalized = packageName.trim().lowercase()
        if (normalized.isEmpty()) return true
        if (normalized == backend.selfPackageName.lowercase()) return true
        if (normalized in PROTECTED_PACKAGES) return true
        val launcher = backend.getDefaultLauncherPackage()?.trim()?.lowercase()
        if (!launcher.isNullOrEmpty() && normalized == launcher) return true
        return false
    }

    fun enforce(policy: AndroidPolicy, nowMs: Long = System.currentTimeMillis()): EnforcementReport {
        if (!backend.isDeviceOwner()) {
            return EnforcementReport(
                deviceOwnerActive = false,
                effectiveLocked = policy.isEffectivelyLocked(nowMs),
                hiddenPackages = emptySet(),
                privateDnsMode = store.lastPrivateDnsMode,
                activeRestrictions = emptySet(),
                uninstallBlocked = false,
            )
        }

        val effectiveLocked = policy.isEffectivelyLocked(nowMs)
        val hasUnexpiredSession = policy.hasUnexpiredSession(nowMs)
        val shouldHidePackages = effectiveLocked || hasUnexpiredSession
        val expiredOfflineLock = policy.locked && !effectiveLocked

        // 1. App hiding & clean restoration (never hides critical system apps or default launcher)
        val previousHidden = store.hiddenPackages
        val targetHidden = if (shouldHidePackages) {
            policy.blockedPackages
                .map { it.trim().lowercase() }
                .filter { it.isNotEmpty() && !isProtectedPackage(it) }
                .toSet()
        } else {
            emptySet()
        }

        for (pkg in previousHidden - targetHidden) {
            backend.setApplicationHidden(pkg, false)
        }

        val nowHidden = mutableSetOf<String>()
        for (pkg in targetHidden) {
            val ok = backend.setApplicationHidden(pkg, true)
            if (ok || pkg in previousHidden) {
                nowHidden.add(pkg)
            }
        }
        store.hiddenPackages = nowHidden

        // 2. Private DNS hostname enforcement
        val dnsHost = policy.privateDnsHost?.trim()?.ifEmpty { null }
        val enforcePrivateDns = dnsHost != null && (
            effectiveLocked ||
                hasUnexpiredSession ||
                (!expiredOfflineLock && policy.restrictions.disallowConfigPrivateDns)
            )

        val privateDnsMode = if (enforcePrivateDns && dnsHost != null) {
            if (backend.setGlobalPrivateDnsSpecifiedHost(dnsHost)) {
                "specified_host"
            } else {
                "error"
            }
        } else if (store.lastPrivateDnsMode == "specified_host") {
            if (backend.setGlobalPrivateDnsOpportunistic()) "opportunistic" else "error"
        } else {
            "opportunistic"
        }
        store.lastPrivateDnsMode = privateDnsMode

        // 3. User restrictions (session-scoped vs always-on restrictions)
        val desiredRestrictions = buildDesiredRestrictions(policy, effectiveLocked, expiredOfflineLock)
        val previouslyApplied = store.appliedRestrictions

        // Clear any managed restriction that is no longer desired
        for (restriction in (ALL_MANAGED_RESTRICTIONS + previouslyApplied) - desiredRestrictions) {
            backend.clearUserRestriction(restriction)
        }
        for (restriction in desiredRestrictions) {
            backend.addUserRestriction(restriction)
        }
        store.appliedRestrictions = desiredRestrictions

        // 4. Uninstall protection for the DPC itself
        val uninstallBlocked = effectiveLocked || policy.restrictions.disallowUninstallDpc
        backend.setUninstallBlocked(backend.selfPackageName, uninstallBlocked)

        return EnforcementReport(
            deviceOwnerActive = true,
            effectiveLocked = effectiveLocked,
            hiddenPackages = nowHidden,
            privateDnsMode = privateDnsMode,
            activeRestrictions = desiredRestrictions,
            uninstallBlocked = uninstallBlocked,
        )
    }

    fun enforceCached(nowMs: Long = System.currentTimeMillis()): EnforcementReport? {
        val cached = store.loadCachedPolicy() ?: return null
        return enforce(cached, nowMs)
    }

    private fun buildDesiredRestrictions(
        policy: AndroidPolicy,
        effectiveLocked: Boolean,
        expiredOfflineLock: Boolean,
    ): Set<String> {
        if (expiredOfflineLock) {
            // Timed focus session expired while offline: release session restrictions cleanly.
            return emptySet()
        }

        val r = policy.restrictions
        val desired = mutableSetOf<String>()
        if (r.disallowConfigPrivateDns) desired.add(RESTRICTION_DISALLOW_CONFIG_PRIVATE_DNS)
        if (r.disallowConfigVpn) desired.add(RESTRICTION_DISALLOW_CONFIG_VPN)
        if (r.disallowConfigDateTime) desired.add(RESTRICTION_DISALLOW_CONFIG_DATE_TIME)
        if (r.disallowSafeBoot) desired.add(RESTRICTION_DISALLOW_SAFE_BOOT)
        if (r.disallowFactoryReset) desired.add(RESTRICTION_DISALLOW_FACTORY_RESET)
        if (r.disallowInstallUnknownSources) desired.add(RESTRICTION_DISALLOW_INSTALL_UNKNOWN_SOURCES)
        if (r.disallowDebuggingFeatures) desired.add(RESTRICTION_DISALLOW_DEBUGGING_FEATURES)
        if (effectiveLocked || r.disallowAddUser) desired.add(RESTRICTION_DISALLOW_ADD_USER)
        return desired
    }

    companion object {
        // Compile-time android.os.UserManager constants (inlined by kotlinc, safe on pure JVM tests)
        const val RESTRICTION_DISALLOW_CONFIG_PRIVATE_DNS = UserManager.DISALLOW_CONFIG_PRIVATE_DNS
        const val RESTRICTION_DISALLOW_CONFIG_VPN = UserManager.DISALLOW_CONFIG_VPN
        const val RESTRICTION_DISALLOW_CONFIG_DATE_TIME = UserManager.DISALLOW_CONFIG_DATE_TIME
        const val RESTRICTION_DISALLOW_SAFE_BOOT = UserManager.DISALLOW_SAFE_BOOT
        const val RESTRICTION_DISALLOW_FACTORY_RESET = UserManager.DISALLOW_FACTORY_RESET
        const val RESTRICTION_DISALLOW_INSTALL_UNKNOWN_SOURCES = UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES
        const val RESTRICTION_DISALLOW_ADD_USER = UserManager.DISALLOW_ADD_USER
        const val RESTRICTION_DISALLOW_DEBUGGING_FEATURES = UserManager.DISALLOW_DEBUGGING_FEATURES

        val ALL_MANAGED_RESTRICTIONS: Set<String> = setOf(
            RESTRICTION_DISALLOW_CONFIG_PRIVATE_DNS,
            RESTRICTION_DISALLOW_CONFIG_VPN,
            RESTRICTION_DISALLOW_CONFIG_DATE_TIME,
            RESTRICTION_DISALLOW_SAFE_BOOT,
            RESTRICTION_DISALLOW_FACTORY_RESET,
            RESTRICTION_DISALLOW_INSTALL_UNKNOWN_SOURCES,
            RESTRICTION_DISALLOW_ADD_USER,
            RESTRICTION_DISALLOW_DEBUGGING_FEATURES,
        )

        val PROTECTED_PACKAGES: Set<String> = setOf(
            "com.noescape.dpc",
            "com.android.settings",
            "com.android.systemui",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.phone",
            "com.android.emergency",
            "com.android.server.telecom",
            "com.android.providers.telephony",
            "com.android.incallui",
            "com.samsung.android.dialer",
            "com.samsung.android.incallui",
        )
    }
}
