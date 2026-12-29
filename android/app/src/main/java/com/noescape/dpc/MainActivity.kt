package com.noescape.dpc

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var store: DeviceProtectedPrefsStore
    private lateinit var backend: AndroidPolicyBackend

    private lateinit var badgeLockState: TextView
    private lateinit var badgeDeviceOwner: TextView
    private lateinit var tvActiveSession: TextView
    private lateinit var tvCountdown: TextView
    private lateinit var tvHiddenCount: TextView
    private lateinit var tvPrivateDns: TextView
    private lateinit var tvLastSync: TextView
    private lateinit var tvSyncError: TextView
    private lateinit var btnSyncNow: Button

    private lateinit var cardEnrolled: LinearLayout
    private lateinit var tvEnrolledServer: TextView
    private lateinit var tvEnrolledDevice: TextView

    private lateinit var cardSetup: LinearLayout
    private lateinit var etServerUrl: EditText
    private lateinit var etDeviceToken: EditText
    private lateinit var tvSetupError: TextView
    private lateinit var btnConnect: Button

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val timeFormat = SimpleDateFormat("MMM d, HH:mm:ss", Locale.US)

    private val statusReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            renderStatus()
        }
    }

    private val countdownTicker = object : Runnable {
        override fun run() {
            renderStatus()
            mainHandler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        store = DeviceProtectedPrefsStore(this)
        backend = AndroidPolicyBackend(this)

        badgeLockState = findViewById(R.id.badgeLockState)
        badgeDeviceOwner = findViewById(R.id.badgeDeviceOwner)
        tvActiveSession = findViewById(R.id.tvActiveSession)
        tvCountdown = findViewById(R.id.tvCountdown)
        tvHiddenCount = findViewById(R.id.tvHiddenCount)
        tvPrivateDns = findViewById(R.id.tvPrivateDns)
        tvLastSync = findViewById(R.id.tvLastSync)
        tvSyncError = findViewById(R.id.tvSyncError)
        btnSyncNow = findViewById(R.id.btnSyncNow)

        cardEnrolled = findViewById(R.id.cardEnrolled)
        tvEnrolledServer = findViewById(R.id.tvEnrolledServer)
        tvEnrolledDevice = findViewById(R.id.tvEnrolledDevice)

        cardSetup = findViewById(R.id.cardSetup)
        etServerUrl = findViewById(R.id.etServerUrl)
        etDeviceToken = findViewById(R.id.etDeviceToken)
        tvSetupError = findViewById(R.id.tvSetupError)
        btnConnect = findViewById(R.id.btnConnect)

        btnSyncNow.setOnClickListener { runManualSync() }
        btnConnect.setOnClickListener { handleConnectSubmit() }

        if (store.isConfigured) {
            SyncScheduler.ensurePeriodicSync(this)
        }
        renderStatus()
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(PolicySyncWorker.ACTION_STATUS_UPDATED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(statusReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(statusReceiver, filter)
        }
        mainHandler.post(countdownTicker)
    }

    override fun onStop() {
        super.onStop()
        mainHandler.removeCallbacks(countdownTicker)
        try {
            unregisterReceiver(statusReceiver)
        } catch (_: Exception) {
            // Ignore if already unregistered
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdownNow()
    }

    private fun handleConnectSubmit() {
        val url = etServerUrl.text?.toString()
        val token = etDeviceToken.text?.toString()
        val result = SetupConfigurator(store).configure(url, token)

        when (result) {
            is ConfigResult.Configured -> {
                tvSetupError.visibility = View.GONE
                etDeviceToken.setText("")
                if (backend.isDeviceOwner()) {
                    backend.setUninstallBlocked(backend.selfPackageName, true)
                }
                SyncScheduler.ensurePeriodicSync(this)
                renderStatus()
                runManualSync()
            }

            is ConfigResult.RejectedLocked -> {
                tvSetupError.text = "Configuration is locked during an active focus session."
                tvSetupError.visibility = View.VISIBLE
            }

            is ConfigResult.RejectedAlreadyConfigured -> {
                tvSetupError.text = "Device is already enrolled."
                tvSetupError.visibility = View.VISIBLE
            }

            is ConfigResult.InvalidInput -> {
                tvSetupError.text = result.reason
                tvSetupError.visibility = View.VISIBLE
            }
        }
    }

    private fun runManualSync() {
        if (!store.isConfigured) {
            tvSyncError.text = "Configure your server URL and device token first."
            tvSyncError.visibility = View.VISIBLE
            return
        }
        btnSyncNow.isEnabled = false
        btnSyncNow.setText(R.string.syncing)
        executor.execute {
            PolicySyncRunner.syncNow(applicationContext)
            mainHandler.post {
                btnSyncNow.isEnabled = true
                btnSyncNow.setText(R.string.sync_now)
                renderStatus()
            }
        }
    }

    private fun renderStatus() {
        val nowMs = System.currentTimeMillis()
        val isOwner = backend.isDeviceOwner()
        val policy = store.loadCachedPolicy()
        val isLocked = policy?.isEffectivelyLocked(nowMs) == true

        // Device Owner badge
        if (isOwner) {
            badgeDeviceOwner.text = "Active"
            badgeDeviceOwner.setBackgroundResource(R.drawable.badge_unlocked)
            badgeDeviceOwner.setTextColor(ContextCompat.getColor(this, R.color.badge_unlocked_text))
        } else {
            badgeDeviceOwner.text = "Not Active"
            badgeDeviceOwner.setBackgroundResource(R.drawable.badge_locked)
            badgeDeviceOwner.setTextColor(ContextCompat.getColor(this, R.color.badge_locked_text))
        }

        // Lock state badge
        if (isLocked) {
            badgeLockState.text = "LOCKED"
            badgeLockState.setBackgroundResource(R.drawable.badge_locked)
            badgeLockState.setTextColor(ContextCompat.getColor(this, R.color.badge_locked_text))
        } else {
            badgeLockState.text = "UNLOCKED"
            badgeLockState.setBackgroundResource(R.drawable.badge_unlocked)
            badgeLockState.setTextColor(ContextCompat.getColor(this, R.color.badge_unlocked_text))
        }

        // Active session & countdown
        val activeSessions = policy?.unexpiredSessions(nowMs).orEmpty()
        if (activeSessions.isNotEmpty()) {
            val primary = activeSessions.first()
            val extraCount = activeSessions.size - 1
            tvActiveSession.text = if (extraCount > 0) {
                "${primary.name} (+$extraCount more)"
            } else {
                primary.name
            }
            tvCountdown.visibility = View.VISIBLE
            tvCountdown.text = if (primary.endsAtMs == null) {
                "Permanent lockdown"
            } else {
                "${formatRemaining(primary.endsAtMs - nowMs)} remaining"
            }
        } else if (isLocked) {
            tvActiveSession.text = "Append-Only Lockdown"
            tvCountdown.visibility = View.GONE
        } else {
            tvActiveSession.text = "No active session"
            tvCountdown.visibility = View.GONE
        }

        // Hidden apps count
        val hiddenCount = store.hiddenPackages.size
        tvHiddenCount.text = hiddenCount.toString()

        // Private DNS status
        val dnsHost = policy?.privateDnsHost
        val dnsMode = store.lastPrivateDnsMode
        tvPrivateDns.text = when {
            !dnsHost.isNullOrBlank() && dnsMode == "specified_host" -> "$dnsHost (enforced)"
            !dnsHost.isNullOrBlank() -> "$dnsHost ($dnsMode)"
            else -> "Not enforced"
        }

        // Last sync timestamp
        val lastSync = store.lastSyncAtMs
        tvLastSync.text = if (lastSync > 0L) {
            "Last sync: ${timeFormat.format(Date(lastSync))}"
        } else {
            "Last sync: Never"
        }

        val err = store.lastSyncError
        if (!err.isNullOrBlank()) {
            tvSyncError.text = err
            tvSyncError.visibility = View.VISIBLE
        } else {
            tvSyncError.visibility = View.GONE
        }

        // Enrollment / Setup form visibility (strictly disabled & hidden once enrolled or locked)
        val configured = store.isConfigured
        if (configured || isLocked) {
            cardSetup.visibility = View.GONE
            etServerUrl.isEnabled = false
            etDeviceToken.isEnabled = false
            btnConnect.isEnabled = false

            cardEnrolled.visibility = View.VISIBLE
            tvEnrolledServer.text = store.serverUrl ?: (policy?.serverHost ?: "Enrolled")
            val devId = store.deviceId ?: policy?.deviceId
            tvEnrolledDevice.text = if (!devId.isNullOrBlank()) {
                "Device ID: $devId · Configuration locked"
            } else {
                "Configuration locked"
            }
        } else {
            cardSetup.visibility = View.VISIBLE
            etServerUrl.isEnabled = true
            etDeviceToken.isEnabled = true
            btnConnect.isEnabled = true
            cardEnrolled.visibility = View.GONE
        }
    }

    private fun formatRemaining(diffMs: Long): String {
        val totalSeconds = (diffMs / 1000L).coerceAtLeast(0L)
        val hours = totalSeconds / 3600L
        val minutes = (totalSeconds % 3600L) / 60L
        val seconds = totalSeconds % 60L
        return when {
            hours > 0L -> String.format(Locale.US, "%dh %02dm %02ds", hours, minutes, seconds)
            minutes > 0L -> String.format(Locale.US, "%dm %02ds", minutes, seconds)
            else -> String.format(Locale.US, "%ds", seconds)
        }
    }
}
