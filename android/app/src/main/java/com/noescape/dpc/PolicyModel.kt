package com.noescape.dpc

import org.json.JSONArray
import org.json.JSONObject

data class ActiveSession(
    val id: String,
    val name: String,
    val endsAtMs: Long?,
) {
    fun isUnexpiredAt(nowMs: Long): Boolean = endsAtMs == null || endsAtMs > nowMs
}

data class PolicyRestrictions(
    val disallowConfigPrivateDns: Boolean = false,
    val disallowConfigVpn: Boolean = false,
    val disallowConfigDateTime: Boolean = false,
    val disallowSafeBoot: Boolean = false,
    val disallowFactoryReset: Boolean = false,
    val disallowUninstallDpc: Boolean = true,
    val disallowInstallUnknownSources: Boolean = false,
    val disallowDebuggingFeatures: Boolean = false,
    val disallowAddUser: Boolean = false,
)

data class AndroidPolicy(
    val version: Int,
    val deviceId: String,
    val serverHost: String,
    val locked: Boolean,
    val activeSessions: List<ActiveSession>,
    val blockedPackages: List<String>,
    val blockedDomains: List<String>,
    val privateDnsHost: String?,
    val dohUrl: String,
    val restrictions: PolicyRestrictions,
    val pollIntervalSeconds: Int,
    val updatedAtMs: Long,
) {
    /**
     * Offline-resilient lock check:
     * - If server reported `locked == false`, returns false.
     * - If server reported `locked == true`:
     *   - If there are no active sessions (e.g. append-only lockdown) or at least one session
     *     is permanent (`endsAtMs == null`) or still unexpired (`endsAtMs > nowMs`), returns true.
     *   - If all timed sessions in the cached payload have already expired (`endsAtMs <= nowMs`),
     *     returns false so an offline device unlocks cleanly when a focus session ends.
     */
    fun isEffectivelyLocked(nowMs: Long): Boolean {
        if (!locked) return false
        if (activeSessions.isEmpty()) return true
        return activeSessions.any { it.isUnexpiredAt(nowMs) }
    }

    fun hasUnexpiredSession(nowMs: Long): Boolean =
        activeSessions.any { it.isUnexpiredAt(nowMs) }

    fun unexpiredSessions(nowMs: Long): List<ActiveSession> =
        activeSessions.filter { it.isUnexpiredAt(nowMs) }

    fun earliestExpirationMs(nowMs: Long): Long? =
        activeSessions
            .mapNotNull { it.endsAtMs }
            .filter { it > nowMs }
            .minOrNull()
}

object PolicyParser {

    fun parse(rawJson: String?): AndroidPolicy? {
        if (rawJson.isNullOrBlank()) return null
        return try {
            val obj = JSONObject(rawJson)
            val version = obj.optInt("version", 0)
            if (version < 1) return null

            val deviceId = obj.optString("device_id", "").trim()
            if (deviceId.isEmpty()) return null

            val serverHost = obj.optString("server_host", "").trim()
            val locked = obj.optBoolean("locked", false)

            val sessions = mutableListOf<ActiveSession>()
            val sessionsArr = obj.optJSONArray("active_sessions")
            if (sessionsArr != null) {
                for (i in 0 until sessionsArr.length()) {
                    val item = sessionsArr.optJSONObject(i) ?: continue
                    val id = item.optString("id", "").trim()
                    val name = item.optString("name", "").trim().ifEmpty { "Focus Session" }
                    if (id.isEmpty()) continue
                    val endsAt = if (item.isNull("ends_at")) {
                        null
                    } else {
                        val rawEnds = item.optLong("ends_at", -1L)
                        if (rawEnds > 0L) rawEnds else null
                    }
                    sessions.add(ActiveSession(id = id, name = name, endsAtMs = endsAt))
                }
            }

            val blockedPackages = parseStringList(obj.optJSONArray("blocked_packages"))
                .map { it.lowercase() }
                .distinct()
                .sorted()

            val blockedDomains = parseStringList(obj.optJSONArray("blocked_domains"))
                .map { it.lowercase() }
                .distinct()
                .sorted()

            val privateDnsHost = if (obj.isNull("private_dns_host")) {
                null
            } else {
                obj.optString("private_dns_host", "").trim().lowercase().ifEmpty { null }
            }

            val dohUrl = obj.optString("doh_url", "").trim()

            val restObj = obj.optJSONObject("restrictions")
            val restrictions = if (restObj != null) {
                PolicyRestrictions(
                    disallowConfigPrivateDns = restObj.optBoolean("disallow_config_private_dns", locked),
                    disallowConfigVpn = restObj.optBoolean("disallow_config_vpn", locked),
                    disallowConfigDateTime = restObj.optBoolean("disallow_config_date_time", locked),
                    disallowSafeBoot = restObj.optBoolean("disallow_safe_boot", locked),
                    disallowFactoryReset = restObj.optBoolean("disallow_factory_reset", locked),
                    disallowUninstallDpc = restObj.optBoolean("disallow_uninstall_dpc", true),
                    disallowInstallUnknownSources = restObj.optBoolean("disallow_install_unknown_sources", locked),
                    disallowDebuggingFeatures = restObj.optBoolean("disallow_debugging_features", false),
                    disallowAddUser = restObj.optBoolean("disallow_add_user", locked),
                )
            } else {
                PolicyRestrictions(
                    disallowConfigPrivateDns = locked,
                    disallowConfigVpn = locked,
                    disallowConfigDateTime = locked,
                    disallowSafeBoot = locked,
                    disallowFactoryReset = locked,
                    disallowUninstallDpc = true,
                    disallowInstallUnknownSources = locked,
                    disallowDebuggingFeatures = false,
                    disallowAddUser = locked,
                )
            }

            val rawPoll = obj.optInt("poll_interval_seconds", 60)
            val pollIntervalSeconds = rawPoll.coerceIn(15, 3600)
            val updatedAtMs = obj.optLong("updated_at", 0L).coerceAtLeast(0L)

            AndroidPolicy(
                version = version,
                deviceId = deviceId,
                serverHost = serverHost,
                locked = locked,
                activeSessions = sessions,
                blockedPackages = blockedPackages,
                blockedDomains = blockedDomains,
                privateDnsHost = privateDnsHost,
                dohUrl = dohUrl,
                restrictions = restrictions,
                pollIntervalSeconds = pollIntervalSeconds,
                updatedAtMs = updatedAtMs,
            )
        } catch (_: Exception) {
            null
        }
    }

    fun toJson(policy: AndroidPolicy): String {
        val obj = JSONObject()
        obj.put("version", policy.version)
        obj.put("device_id", policy.deviceId)
        obj.put("server_host", policy.serverHost)
        obj.put("locked", policy.locked)

        val sessionsArr = JSONArray()
        for (s in policy.activeSessions) {
            val item = JSONObject()
            item.put("id", s.id)
            item.put("name", s.name)
            if (s.endsAtMs != null) {
                item.put("ends_at", s.endsAtMs)
            } else {
                item.put("ends_at", JSONObject.NULL)
            }
            sessionsArr.put(item)
        }
        obj.put("active_sessions", sessionsArr)

        obj.put("blocked_packages", JSONArray(policy.blockedPackages))
        obj.put("blocked_domains", JSONArray(policy.blockedDomains))
        if (policy.privateDnsHost != null) {
            obj.put("private_dns_host", policy.privateDnsHost)
        } else {
            obj.put("private_dns_host", JSONObject.NULL)
        }
        obj.put("doh_url", policy.dohUrl)

        val rest = JSONObject()
        rest.put("disallow_config_private_dns", policy.restrictions.disallowConfigPrivateDns)
        rest.put("disallow_config_vpn", policy.restrictions.disallowConfigVpn)
        rest.put("disallow_config_date_time", policy.restrictions.disallowConfigDateTime)
        rest.put("disallow_safe_boot", policy.restrictions.disallowSafeBoot)
        rest.put("disallow_factory_reset", policy.restrictions.disallowFactoryReset)
        rest.put("disallow_uninstall_dpc", policy.restrictions.disallowUninstallDpc)
        rest.put("disallow_install_unknown_sources", policy.restrictions.disallowInstallUnknownSources)
        rest.put("disallow_debugging_features", policy.restrictions.disallowDebuggingFeatures)
        rest.put("disallow_add_user", policy.restrictions.disallowAddUser)
        obj.put("restrictions", rest)

        obj.put("poll_interval_seconds", policy.pollIntervalSeconds)
        obj.put("updated_at", policy.updatedAtMs)
        return obj.toString()
    }

    private fun parseStringList(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val out = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val s = arr.optString(i, "").trim()
            if (s.isNotEmpty()) out.add(s)
        }
        return out
    }
}
