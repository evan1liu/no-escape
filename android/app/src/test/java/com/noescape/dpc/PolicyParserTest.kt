package com.noescape.dpc

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PolicyParserTest {

    @Test
    fun parsesValidLockedPolicyPayload() {
        val now = 1_750_000_000_000L
        val endsAt = now + 3_600_000L
        val json = """
            {
              "version": 1,
              "device_id": "android-pixel-9",
              "server_host": "no-escape.example.com",
              "locked": true,
              "active_sessions": [
                { "id": "sess-1", "name": "Deep Work", "ends_at": $endsAt }
              ],
              "blocked_packages": ["com.instagram.android", "com.zhiliaoapp.musically"],
              "blocked_domains": ["instagram.com", "tiktok.com"],
              "private_dns_host": "dns.example.com",
              "doh_url": "https://no-escape.example.com/dns-query/android-pixel-9",
              "restrictions": {
                "disallow_config_private_dns": true,
                "disallow_config_vpn": true,
                "disallow_config_date_time": true,
                "disallow_safe_boot": true,
                "disallow_factory_reset": true,
                "disallow_uninstall_dpc": true,
                "disallow_install_unknown_sources": true,
                "disallow_debugging_features": false
              },
              "poll_interval_seconds": 60,
              "updated_at": $now
            }
        """.trimIndent()

        val policy = PolicyParser.parse(json)
        assertNotNull(policy)
        policy!!

        assertEquals(1, policy.version)
        assertEquals("android-pixel-9", policy.deviceId)
        assertEquals("no-escape.example.com", policy.serverHost)
        assertTrue(policy.locked)
        assertEquals(1, policy.activeSessions.size)
        assertEquals("sess-1", policy.activeSessions[0].id)
        assertEquals("Deep Work", policy.activeSessions[0].name)
        assertEquals(endsAt, policy.activeSessions[0].endsAtMs)
        assertEquals(listOf("com.instagram.android", "com.zhiliaoapp.musically"), policy.blockedPackages)
        assertEquals(listOf("instagram.com", "tiktok.com"), policy.blockedDomains)
        assertEquals("dns.example.com", policy.privateDnsHost)
        assertEquals("https://no-escape.example.com/dns-query/android-pixel-9", policy.dohUrl)
        assertTrue(policy.restrictions.disallowConfigPrivateDns)
        assertTrue(policy.restrictions.disallowConfigVpn)
        assertTrue(policy.restrictions.disallowConfigDateTime)
        assertTrue(policy.restrictions.disallowSafeBoot)
        assertTrue(policy.restrictions.disallowFactoryReset)
        assertTrue(policy.restrictions.disallowUninstallDpc)
        assertTrue(policy.restrictions.disallowInstallUnknownSources)
        assertFalse(policy.restrictions.disallowDebuggingFeatures)
        assertTrue(policy.restrictions.disallowAddUser)
        assertEquals(60, policy.pollIntervalSeconds)
        assertEquals(now, policy.updatedAtMs)
    }

    @Test
    fun parsesValidUnlockedPolicyPayload() {
        val json = """
            {
              "version": 1,
              "device_id": "android-pixel-9",
              "server_host": "no-escape.example.com",
              "locked": false,
              "active_sessions": [],
              "blocked_packages": [],
              "blocked_domains": [],
              "private_dns_host": null,
              "doh_url": "https://no-escape.example.com/dns-query/android-pixel-9",
              "restrictions": {
                "disallow_config_private_dns": false,
                "disallow_config_vpn": false,
                "disallow_config_date_time": false,
                "disallow_safe_boot": false,
                "disallow_factory_reset": false,
                "disallow_uninstall_dpc": true,
                "disallow_install_unknown_sources": false,
                "disallow_debugging_features": false
              },
              "poll_interval_seconds": 120,
              "updated_at": 1750000000000
            }
        """.trimIndent()

        val policy = PolicyParser.parse(json)
        assertNotNull(policy)
        policy!!

        assertFalse(policy.locked)
        assertFalse(policy.isEffectivelyLocked(1_750_000_000_000L))
        assertNull(policy.privateDnsHost)
        assertTrue(policy.activeSessions.isEmpty())
        assertTrue(policy.restrictions.disallowUninstallDpc)
        assertFalse(policy.restrictions.disallowSafeBoot)
        assertFalse(policy.restrictions.disallowAddUser)
        assertEquals(120, policy.pollIntervalSeconds)
    }

    @Test
    fun handlesMalformedAndInvalidJsonDefensively() {
        assertNull(PolicyParser.parse(null))
        assertNull(PolicyParser.parse(""))
        assertNull(PolicyParser.parse("{not valid json"))
        assertNull(PolicyParser.parse("{}"))
        assertNull(PolicyParser.parse("""{"version": 0, "device_id": "dev-1"}"""))
        assertNull(PolicyParser.parse("""{"version": 1, "device_id": ""}"""))
    }

    @Test
    fun offlineSessionExpiryBehaviorIsAccurate() {
        val t0 = 1_750_000_000_000L
        val endsAt = t0 + 1_800_000L // +30 min

        val timedLocked = AndroidPolicy(
            version = 1,
            deviceId = "dev-1",
            serverHost = "host",
            locked = true,
            activeSessions = listOf(ActiveSession("s1", "Focus", endsAt)),
            blockedPackages = listOf("com.instagram.android"),
            blockedDomains = emptyList(),
            privateDnsHost = "dns.host",
            dohUrl = "https://host/dns-query/dev-1",
            restrictions = PolicyRestrictions(disallowSafeBoot = true),
            pollIntervalSeconds = 60,
            updatedAtMs = t0,
        )

        // Still inside session window -> remains locked offline
        assertTrue(timedLocked.isEffectivelyLocked(t0 + 60_000L))
        assertTrue(timedLocked.isEffectivelyLocked(endsAt - 1L))
        // Session end reached while offline -> unlocks cleanly
        assertFalse(timedLocked.isEffectivelyLocked(endsAt))
        assertFalse(timedLocked.isEffectivelyLocked(endsAt + 10_000L))

        // Permanent session (ends_at = null) stays locked offline indefinitely
        val permanentLocked = timedLocked.copy(
            activeSessions = listOf(ActiveSession("s2", "Permanent", null)),
        )
        assertTrue(permanentLocked.isEffectivelyLocked(endsAt + 99_999_999L))

        // Append-only lock with empty active_sessions stays locked offline
        val appendOnlyLocked = timedLocked.copy(activeSessions = emptyList())
        assertTrue(appendOnlyLocked.isEffectivelyLocked(endsAt + 99_999_999L))

        // Round-trip serialization preserves all fields
        val roundTripped = PolicyParser.parse(PolicyParser.toJson(timedLocked))
        assertEquals(timedLocked, roundTripped)
    }

    @Test
    fun checkinPayloadMatchesWorkerContract() {
        val payload = CheckinPayload(
            dpcVersion = "1.0.0",
            deviceOwnerActive = true,
            hiddenPackagesCount = 4,
            privateDnsMode = "specified_host",
            androidSdk = 34,
        )
        val obj = JSONObject(payload.toJsonString())
        assertEquals("1.0.0", obj.getString("dpc_version"))
        assertTrue(obj.getBoolean("device_owner_active"))
        assertEquals(4, obj.getInt("hidden_packages_count"))
        assertEquals("specified_host", obj.getString("private_dns_mode"))
        assertEquals(34, obj.getInt("android_sdk"))
    }
}
