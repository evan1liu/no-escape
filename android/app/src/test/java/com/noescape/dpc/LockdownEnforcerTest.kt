package com.noescape.dpc

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class InMemoryPreferenceStore : PreferenceStore {
    override var serverUrl: String? = null
    override var deviceToken: String? = null
    override var deviceId: String? = null
    override var cachedPolicyJson: String? = null
    override var hiddenPackages: Set<String> = emptySet()
    override var appliedRestrictions: Set<String> = emptySet()
    override var lastSyncAtMs: Long = 0L
    override var lastSyncError: String? = null
    override var lastPrivateDnsMode: String = "off"
}

private class FakePolicyBackend(
    var deviceOwner: Boolean = true,
    override val selfPackageName: String = "com.noescape.dpc",
    var defaultLauncher: String? = "com.google.android.apps.nexuslauncher",
) : PolicyBackend {
    val hiddenState = mutableMapOf<String, Boolean>()
    val activeRestrictions = mutableSetOf<String>()
    val uninstallBlockedPackages = mutableMapOf<String, Boolean>()
    var privateDnsHost: String? = null
    var privateDnsOpportunisticCalls: Int = 0

    override fun isDeviceOwner(): Boolean = deviceOwner

    override fun getDefaultLauncherPackage(): String? = defaultLauncher

    override fun setApplicationHidden(packageName: String, hidden: Boolean): Boolean {
        hiddenState[packageName] = hidden
        return true
    }

    override fun setGlobalPrivateDnsSpecifiedHost(host: String): Boolean {
        privateDnsHost = host
        return true
    }

    override fun setGlobalPrivateDnsOpportunistic(): Boolean {
        privateDnsHost = null
        privateDnsOpportunisticCalls++
        return true
    }

    override fun addUserRestriction(restriction: String) {
        activeRestrictions.add(restriction)
    }

    override fun clearUserRestriction(restriction: String) {
        activeRestrictions.remove(restriction)
    }

    override fun setUninstallBlocked(packageName: String, blocked: Boolean) {
        uninstallBlockedPackages[packageName] = blocked
    }
}

class LockdownEnforcerTest {

    private val now = 1_750_000_000_000L

    private fun lockedPolicy(
        blockedPackages: List<String> = listOf("com.instagram.android", "com.zhiliaoapp.musically"),
        endsAtMs: Long? = now + 3_600_000L,
        privateDnsHost: String? = "dns.noescape.test",
        disallowDebugging: Boolean = false,
    ): AndroidPolicy = AndroidPolicy(
        version = 1,
        deviceId = "android-test-1",
        serverHost = "no-escape.test",
        locked = true,
        activeSessions = listOf(ActiveSession("s1", "Deep Work", endsAtMs)),
        blockedPackages = blockedPackages,
        blockedDomains = listOf("instagram.com"),
        privateDnsHost = privateDnsHost,
        dohUrl = "https://no-escape.test/dns-query/android-test-1",
        restrictions = PolicyRestrictions(
            disallowConfigPrivateDns = true,
            disallowConfigVpn = true,
            disallowConfigDateTime = true,
            disallowSafeBoot = true,
            disallowFactoryReset = true,
            disallowUninstallDpc = true,
            disallowInstallUnknownSources = true,
            disallowDebuggingFeatures = disallowDebugging,
            disallowAddUser = true,
        ),
        pollIntervalSeconds = 60,
        updatedAtMs = now,
    )

    private fun unlockedPolicy(
        disallowUninstallDpc: Boolean = true,
        blockedPackages: List<String> = listOf("com.instagram.android"),
    ): AndroidPolicy = AndroidPolicy(
        version = 1,
        deviceId = "android-test-1",
        serverHost = "no-escape.test",
        locked = false,
        activeSessions = emptyList(),
        blockedPackages = blockedPackages,
        blockedDomains = emptyList(),
        privateDnsHost = "dns.noescape.test",
        dohUrl = "https://no-escape.test/dns-query/android-test-1",
        restrictions = PolicyRestrictions(
            disallowConfigPrivateDns = false,
            disallowConfigVpn = false,
            disallowConfigDateTime = false,
            disallowSafeBoot = false,
            disallowFactoryReset = false,
            disallowUninstallDpc = disallowUninstallDpc,
            disallowInstallUnknownSources = false,
            disallowDebuggingFeatures = false,
            disallowAddUser = false,
        ),
        pollIntervalSeconds = 60,
        updatedAtMs = now,
    )

    @Test
    fun lockEnforcesAppHidingPrivateDnsRestrictionsAndUninstallBlock() {
        val backend = FakePolicyBackend()
        val store = InMemoryPreferenceStore()
        val enforcer = LockdownEnforcer(backend, store)

        val report = enforcer.enforce(lockedPolicy(disallowDebugging = true), now)

        assertTrue(report.deviceOwnerActive)
        assertTrue(report.effectiveLocked)
        assertEquals(setOf("com.instagram.android", "com.zhiliaoapp.musically"), report.hiddenPackages)
        assertEquals(true, backend.hiddenState["com.instagram.android"])
        assertEquals(true, backend.hiddenState["com.zhiliaoapp.musically"])

        assertEquals("dns.noescape.test", backend.privateDnsHost)
        assertEquals("specified_host", report.privateDnsMode)

        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_CONFIG_PRIVATE_DNS))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_CONFIG_VPN))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_CONFIG_DATE_TIME))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_SAFE_BOOT))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_FACTORY_RESET))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_INSTALL_UNKNOWN_SOURCES))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_ADD_USER))
        assertTrue(backend.activeRestrictions.contains(LockdownEnforcer.RESTRICTION_DISALLOW_DEBUGGING_FEATURES))
        assertEquals(true, backend.uninstallBlockedPackages["com.noescape.dpc"])
    }

    @Test
    fun unlockRestoresHiddenPackagesAndClearsSessionRestrictions() {
        val backend = FakePolicyBackend()
        val store = InMemoryPreferenceStore()
        val enforcer = LockdownEnforcer(backend, store)

        // Lock first
        enforcer.enforce(lockedPolicy(), now)
        assertEquals(true, backend.hiddenState["com.instagram.android"])
        assertEquals(true, backend.hiddenState["com.zhiliaoapp.musically"])

        // Unlock (with disallow_uninstall_dpc = true)
        val unlockReport = enforcer.enforce(unlockedPolicy(disallowUninstallDpc = true), now + 1000L)

        assertFalse(unlockReport.effectiveLocked)
        assertTrue(unlockReport.hiddenPackages.isEmpty())
        assertEquals(false, backend.hiddenState["com.instagram.android"])
        assertEquals(false, backend.hiddenState["com.zhiliaoapp.musically"])
        assertTrue(backend.activeRestrictions.isEmpty())
        assertNull(backend.privateDnsHost)
        assertEquals("opportunistic", unlockReport.privateDnsMode)
        assertEquals(true, backend.uninstallBlockedPackages["com.noescape.dpc"])

        // Unlock with disallow_uninstall_dpc = false releases uninstall block
        enforcer.enforce(unlockedPolicy(disallowUninstallDpc = false), now + 2000L)
        assertEquals(false, backend.uninstallBlockedPackages["com.noescape.dpc"])
    }

    @Test
    fun removingPackageFromBlocklistUnhidesOnlyRemovedPackage() {
        val backend = FakePolicyBackend()
        val store = InMemoryPreferenceStore()
        val enforcer = LockdownEnforcer(backend, store)

        enforcer.enforce(lockedPolicy(listOf("com.instagram.android", "com.twitter.android")), now)
        assertEquals(true, backend.hiddenState["com.instagram.android"])
        assertEquals(true, backend.hiddenState["com.twitter.android"])

        enforcer.enforce(lockedPolicy(listOf("com.instagram.android")), now + 1000L)
        assertEquals(true, backend.hiddenState["com.instagram.android"])
        assertEquals(false, backend.hiddenState["com.twitter.android"])
        assertEquals(setOf("com.instagram.android"), store.hiddenPackages)
    }

    @Test
    fun offlineSessionExpirationUnlocksAndRestoresHiddenPackages() {
        val backend = FakePolicyBackend()
        val store = InMemoryPreferenceStore()
        val enforcer = LockdownEnforcer(backend, store)
        val endsAt = now + 60_000L
        val policy = lockedPolicy(endsAtMs = endsAt)

        store.cachedPolicyJson = PolicyParser.toJson(policy)
        enforcer.enforceCached(now)
        assertEquals(true, backend.hiddenState["com.instagram.android"])
        assertTrue(backend.activeRestrictions.isNotEmpty())

        // Simulate offline re-check after session ended
        val afterReport = enforcer.enforceCached(endsAt + 1_000L)!!
        assertFalse(afterReport.effectiveLocked)
        assertEquals(false, backend.hiddenState["com.instagram.android"])
        assertTrue(backend.activeRestrictions.isEmpty())
    }

    @Test
    fun safetyInvariantNeverHidesCriticalSystemAppsOrDefaultLauncher() {
        val backend = FakePolicyBackend(
            defaultLauncher = "com.google.android.apps.nexuslauncher",
        )
        val store = InMemoryPreferenceStore()
        val enforcer = LockdownEnforcer(backend, store)

        val dangerousList = listOf(
            "com.noescape.dpc",
            "com.android.settings",
            "com.android.systemui",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.phone",
            "com.android.emergency",
            "com.google.android.apps.nexuslauncher",
            "com.instagram.android",
        )

        val report = enforcer.enforce(lockedPolicy(blockedPackages = dangerousList), now)

        assertEquals(setOf("com.instagram.android"), report.hiddenPackages)
        assertNull(backend.hiddenState["com.noescape.dpc"])
        assertNull(backend.hiddenState["com.android.settings"])
        assertNull(backend.hiddenState["com.android.systemui"])
        assertNull(backend.hiddenState["com.android.dialer"])
        assertNull(backend.hiddenState["com.google.android.dialer"])
        assertNull(backend.hiddenState["com.android.phone"])
        assertNull(backend.hiddenState["com.android.emergency"])
        assertNull(backend.hiddenState["com.google.android.apps.nexuslauncher"])
        assertEquals(true, backend.hiddenState["com.instagram.android"])
    }

    @Test
    fun reconfigurationIsBlockedWhenAlreadyEnrolledOrLocked() {
        val store = InMemoryPreferenceStore()
        val configurator = SetupConfigurator(store)
        val validToken = "a".repeat(64)

        // Initial setup succeeds
        val first = configurator.configure(
            serverUrl = "https://no-escape.example.com/",
            deviceToken = validToken,
            deviceId = "android-1",
            nowMs = now,
        )
        assertEquals(ConfigResult.Configured, first)
        assertEquals("https://no-escape.example.com", store.serverUrl)
        assertEquals(validToken, store.deviceToken)
        assertEquals("android-1", store.deviceId)

        // Subsequent ADB reconfigure rejected once enrolled
        val second = configurator.configure(
            serverUrl = "https://attacker.example.com",
            deviceToken = "b".repeat(64),
            nowMs = now,
        )
        assertEquals(ConfigResult.RejectedAlreadyConfigured, second)
        assertEquals("https://no-escape.example.com", store.serverUrl)

        // Strictly rejected when locked (even with forceFromProvisioning = true)
        store.cachedPolicyJson = PolicyParser.toJson(lockedPolicy(endsAtMs = now + 60_000L))
        val lockedAttempt = configurator.configure(
            serverUrl = "https://attacker.example.com",
            deviceToken = "c".repeat(64),
            nowMs = now,
            forceFromProvisioning = true,
        )
        assertEquals(ConfigResult.RejectedLocked, lockedAttempt)
        assertEquals("https://no-escape.example.com", store.serverUrl)
    }
}
