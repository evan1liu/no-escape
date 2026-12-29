package com.noescape.dpc

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class PolicySyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val outcome = PolicySyncRunner.syncNow(applicationContext)
        return if (outcome.shouldRetry) Result.retry() else Result.success()
    }

    companion object {
        const val ACTION_STATUS_UPDATED = "com.noescape.dpc.STATUS_UPDATED"
    }
}

data class SyncOutcome(
    val syncedFromServer: Boolean,
    val shouldRetry: Boolean,
    val report: EnforcementReport?,
    val error: String?,
)

object PolicySyncRunner {

    private const val TAG = "PolicySyncRunner"

    fun syncNow(context: Context): SyncOutcome {
        val appContext = context.applicationContext
        val store = DeviceProtectedPrefsStore(appContext)
        val backend = AndroidPolicyBackend(appContext)
        val enforcer = LockdownEnforcer(backend, store)
        val nowMs = System.currentTimeMillis()

        val serverUrl = store.serverUrl
        val deviceToken = store.deviceToken
        if (serverUrl.isNullOrBlank() || deviceToken.isNullOrBlank()) {
            return SyncOutcome(
                syncedFromServer = false,
                shouldRetry = false,
                report = null,
                error = null,
            )
        }

        val outcome = when (val fetched = PolicyClient.fetchPolicy(serverUrl, deviceToken)) {
            is PolicyFetchResult.Success -> {
                store.cachedPolicyJson = fetched.rawJson
                store.deviceId = fetched.policy.deviceId
                store.lastSyncAtMs = nowMs
                store.lastSyncError = null

                val report = enforcer.enforce(fetched.policy, nowMs)

                PolicyClient.sendCheckin(
                    serverUrl = serverUrl,
                    deviceToken = deviceToken,
                    payload = CheckinPayload(
                        dpcVersion = BuildConfig.VERSION_NAME,
                        deviceOwnerActive = report.deviceOwnerActive,
                        hiddenPackagesCount = report.hiddenPackages.size,
                        privateDnsMode = report.privateDnsMode,
                        androidSdk = Build.VERSION.SDK_INT,
                    ),
                )

                val delaySeconds = computeNextSyncDelaySeconds(fetched.policy, nowMs)
                if (delaySeconds != null) {
                    SyncScheduler.scheduleNextAlarm(appContext, delaySeconds)
                }

                SyncOutcome(
                    syncedFromServer = true,
                    shouldRetry = false,
                    report = report,
                    error = null,
                )
            }

            is PolicyFetchResult.Unauthorized -> {
                val msg = "Device token rejected (HTTP ${fetched.statusCode})"
                Log.w(TAG, msg)
                store.lastSyncError = msg
                val report = enforcer.enforceCached(nowMs)
                SyncOutcome(
                    syncedFromServer = false,
                    shouldRetry = false,
                    report = report,
                    error = msg,
                )
            }

            is PolicyFetchResult.Failure -> {
                val msg = "Offline: ${fetched.message}"
                Log.w(TAG, msg)
                store.lastSyncError = msg
                val cached = store.loadCachedPolicy()
                val report = if (cached != null) enforcer.enforce(cached, nowMs) else null
                val retryDelay = if (cached != null) {
                    computeNextSyncDelaySeconds(cached, nowMs) ?: 60L
                } else {
                    120L
                }
                SyncScheduler.scheduleNextAlarm(appContext, retryDelay)
                SyncOutcome(
                    syncedFromServer = false,
                    shouldRetry = true,
                    report = report,
                    error = msg,
                )
            }
        }

        appContext.sendBroadcast(
            Intent(PolicySyncWorker.ACTION_STATUS_UPDATED).setPackage(appContext.packageName),
        )
        return outcome
    }

    internal fun computeNextSyncDelaySeconds(policy: AndroidPolicy, nowMs: Long): Long? {
        val activeOrLocked = policy.isEffectivelyLocked(nowMs) || policy.hasUnexpiredSession(nowMs)
        val basePoll = policy.pollIntervalSeconds.toLong().coerceIn(15L, 900L)
        if (!activeOrLocked) {
            return if (basePoll < 900L) basePoll else null
        }

        val earliestEnd = policy.earliestExpirationMs(nowMs)
        return if (earliestEnd != null) {
            val secsUntilEnd = ((earliestEnd - nowMs) / 1000L + 2L).coerceAtLeast(15L)
            minOf(basePoll, secsUntilEnd)
        } else {
            basePoll
        }
    }
}

object SyncScheduler {

    private const val TAG = "SyncScheduler"
    private const val UNIQUE_PERIODIC_WORK = "no_escape_periodic_policy_sync"
    private const val UNIQUE_IMMEDIATE_WORK = "no_escape_immediate_policy_sync"
    private const val ALARM_REQUEST_CODE = 5255

    fun ensurePeriodicSync(context: Context) {
        try {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<PolicySyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_WORK,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        } catch (e: Exception) {
            Log.w(TAG, "ensurePeriodicSync deferred: ${e.message}")
        }
    }

    fun triggerImmediateSync(context: Context) {
        try {
            val request = OneTimeWorkRequestBuilder<PolicySyncWorker>()
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .build()

            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                UNIQUE_IMMEDIATE_WORK,
                ExistingWorkPolicy.REPLACE,
                request,
            )
        } catch (e: Exception) {
            Log.w(TAG, "triggerImmediateSync deferred: ${e.message}")
        }
    }

    fun scheduleNextAlarm(context: Context, delaySeconds: Long) {
        try {
            val appContext = context.applicationContext
            val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(appContext, SyncAlarmReceiver::class.java)
            val pending = PendingIntent.getBroadcast(
                appContext,
                ALARM_REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val triggerAt = SystemClock.elapsedRealtime() + delaySeconds.coerceAtLeast(15L) * 1000L
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                triggerAt,
                pending,
            )
        } catch (e: Exception) {
            Log.w(TAG, "scheduleNextAlarm failed: ${e.message}")
        }
    }
}

class SyncAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Re-evaluate cached policy immediately (handles offline session expiration on schedule)
        val store = DeviceProtectedPrefsStore(context)
        val enforcer = LockdownEnforcer(AndroidPolicyBackend(context), store)
        enforcer.enforceCached()
        // Trigger online sync via WorkManager
        SyncScheduler.triggerImmediateSync(context)
    }
}
