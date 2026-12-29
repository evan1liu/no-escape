package com.noescape.dpc

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class CheckinPayload(
    val dpcVersion: String,
    val deviceOwnerActive: Boolean,
    val hiddenPackagesCount: Int,
    val privateDnsMode: String,
    val androidSdk: Int,
) {
    fun toJsonString(): String {
        val obj = JSONObject()
        obj.put("dpc_version", dpcVersion)
        obj.put("device_owner_active", deviceOwnerActive)
        obj.put("hidden_packages_count", hiddenPackagesCount)
        obj.put("private_dns_mode", privateDnsMode)
        obj.put("android_sdk", androidSdk)
        return obj.toString()
    }
}

sealed class PolicyFetchResult {
    data class Success(val policy: AndroidPolicy, val rawJson: String) : PolicyFetchResult()
    data class Unauthorized(val statusCode: Int) : PolicyFetchResult()
    data class Failure(val message: String) : PolicyFetchResult()
}

object PolicyClient {

    private const val CONNECT_TIMEOUT_MS = 10_000
    private const val READ_TIMEOUT_MS = 15_000

    fun normalizeServerUrl(raw: String): String {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) return ""
        return if (trimmed.startsWith("https://", ignoreCase = true) ||
            trimmed.startsWith("http://", ignoreCase = true)
        ) {
            trimmed
        } else {
            "https://$trimmed"
        }
    }

    fun fetchPolicy(serverUrl: String, deviceToken: String): PolicyFetchResult {
        val base = normalizeServerUrl(serverUrl)
        if (base.isEmpty() || deviceToken.isBlank()) {
            return PolicyFetchResult.Failure("Missing server URL or device token")
        }

        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$base/api/android/policy")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                useCaches = false
                setRequestProperty("Authorization", "Bearer ${deviceToken.trim()}")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "NoEscapeDPC/${BuildConfig.VERSION_NAME}")
            }

            val code = conn.responseCode
            if (code == 401 || code == 403) {
                return PolicyFetchResult.Unauthorized(code)
            }
            if (code !in 200..299) {
                return PolicyFetchResult.Failure("HTTP $code from /api/android/policy")
            }

            val body = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use {
                it.readText()
            }
            val parsed = PolicyParser.parse(body)
                ?: return PolicyFetchResult.Failure("Invalid policy JSON payload")
            PolicyFetchResult.Success(parsed, body)
        } catch (e: Exception) {
            PolicyFetchResult.Failure(e.message ?: e.javaClass.simpleName)
        } finally {
            conn?.disconnect()
        }
    }

    fun sendCheckin(
        serverUrl: String,
        deviceToken: String,
        payload: CheckinPayload,
    ): Boolean {
        val base = normalizeServerUrl(serverUrl)
        if (base.isEmpty() || deviceToken.isBlank()) return false

        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$base/api/android/checkin")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                doOutput = true
                useCaches = false
                setRequestProperty("Authorization", "Bearer ${deviceToken.trim()}")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "NoEscapeDPC/${BuildConfig.VERSION_NAME}")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toJsonString())
                writer.flush()
            }

            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }
}
