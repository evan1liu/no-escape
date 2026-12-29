# No Escape ($0 Self-Hosted on Cloudflare) — Enrollment & Hardening Guide

Total ongoing cost: **$0/month, $0 upfront** — runs **100% on your own free Cloudflare account** (Workers + D1 + R2 + optional native mTLS APNs), with **zero VPS or Oracle VM required**.

> **Interactive visual guide:** [no-escape.pages.dev](https://no-escape.pages.dev)

## Architecture Overview

Your private Cloudflare Worker (`https://no-escape.<your-subdomain>.workers.dev`) coordinates these enforcement components natively:

1. **Scheduled Encrypted DoH DNS** (`/dns-query/{device}` or **Cloudflare Zero Trust Gateway Free**): Enforces recurring, instant, and permanent focus sessions in your IANA timezone, blocks Apple Private Relay + browser DoH canaries, clamps scheduled-domain TTLs to **30s**, and always preserves Apple APNs/MDM infrastructure during full-internet blackout windows.
2. **Native Apple MDM Server** (`/mdm/checkin`, `/mdm/connect` + native Cloudflare mTLS APNs HTTP/2 Push): Dynamically pushes and removes `blockedAppBundleIDs` on Supervised iPhone & iPad so distracting apps vanish during focus sessions and return afterward with logins/data intact.
3. **Android Enterprise Device Owner API** (`/api/android/policy`, `/api/android/checkin`, `/api/android/provisioning-qr/:deviceId`, `/api/android/setup-script/:deviceId`): Native Android Device Owner DPC (`com.noescape.dpc`) polls policy every 60 seconds to hide blocked apps (`setApplicationHidden`) and lock Private DNS, VPN, date/time, safe boot, factory reset, unknown sources, and DPC uninstall.
4. **Open-Source Santa Sync Server** (`/santa/*`): Syncs every 60 seconds with free **North Pole Security Santa** on macOS (locked via MDM `NonRemovableSystemExtensions` so even `sudo` cannot kill or unload it) to block desktop apps while keeping dev tools working.
5. **Optional On-Device ML NSFW Browser Shield** (`/ext/updates.xml`, `/ext/no-escape-shield.crx` from R2): Self-hosted signed CRX3 Chrome/Brave/Edge extension running TFJS WASM MobileNetV2Mid locally with zero cloud image uploads, force-installed via MDM/Group Policy.
6. **Tighten-Only / Append-Only Control Plane** (`/` & `/api/*`): Create reusable **Blocklists** and start instant, recurring, or permanent **Sessions**. Active locked sessions return HTTP `423 Locked` if you try to stop them early or loosen targets; adding new targets still takes effect immediately.

---

## Step 1: Deploy to Your Own Free Cloudflare Account (2–5 min, $0)

> **Important if you plan to use Stage 2 Zero-Backdoor Lockout later:** Create a **separate dedicated free Cloudflare account** solely for No Escape so timelocking its password and recovery codes never locks you out of your personal dev account.

Pick the starting path that matches what you need today (full details in [worker/README.md](../worker/README.md)):

- **Path 1 — 2-Minute Quick Start (Zero Apple Certs):** Click [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker) or run `./scripts/setup.sh --quick` (`--dns-only`). Provisions D1 + R2, auto-bootstraps the D1 schema via `ensureSchema(env.DB)` on first request, and immediately enables Encrypted DoH DNS, Cloudflare Gateway sync, Android Device Owner (DPC), macOS Santa sync, and Windows lockdown.
- **Path 2 — Full Bulletproof Apple MDM:** Run `./scripts/setup.sh` (interactive menu) or `./scripts/setup.sh --full` for a fresh install — or run `./scripts/setup.sh --add-mdm` to upgrade an existing 1-click browser deploy or Quick Start Worker without clobbering existing resource IDs. This generates your private MDM CA (`pki/ca.crt` + `pki/ca.key`), walks through the free annual Apple Push Certificate ([mdmcert.download](https://mdmcert.download) + [identity.apple.com/pushcert](https://identity.apple.com/pushcert/)), uploads the mTLS cert + secrets, and redeploys.
- **Recommended for 3+ devices:** Connect **Cloudflare Zero Trust Gateway Free** in **Settings** (and optionally bind Gateway API secrets) for unlimited daily DNS queries + built-in Adult Themes filtering so heavy DoH traffic never hits Workers Free's 100k requests/day cap.

> **Back up your PKI offline:** Cloudflare Worker secrets and mTLS bindings are write-only and cannot be downloaded back. Keep an encrypted backup of `apns.pem`, `apns.key`, `ca.crt`, and `ca.key` before deleting local setup copies.

---

## Step 2: macOS — Zero Wipe (~10 min)

> **Note:** On Path 1 (`--quick`), you can already point macOS DNS to your Cloudflare Gateway / Worker DoH URL and sync North Pole Security Santa manually. For SIP-protected non-removable profiles (`dev.noescape.macos.base`), make sure Path 2 Apple MDM is configured (`./scripts/setup.sh --full` or `./scripts/setup.sh --add-mdm`).

1. *(Optional)* Extract exact Santa identifiers for any Mac desktop apps you want to block:
   ```bash
   ./scripts/mac-inspect-apps.sh /Applications/Discord.app /Applications/Telegram.app
   ```
   Add the printed Team ID / Signing ID / CDHash rules to a Blocklist in your No Escape dashboard.
2. Install free open-source **North Pole Security Santa** ([github.com/northpolesec/santa/releases](https://github.com/northpolesec/santa/releases), `.pkg` installer).
3. Open your No Escape dashboard (`https://no-escape.<your-subdomain>.workers.dev/`) → **Devices → Add Device**, choose **macOS**, and download your signed `no-escape-mdm-enroll-<name>.mobileconfig` (generated in-Worker using your private MDM CA).
4. Double-click `no-escape-mdm-enroll-<name>.mobileconfig` → **System Settings → General → Device Management** → Install & Approve.
5. Within ~60 seconds, your Worker automatically pushes:
   - `dev.noescape.macos.base` (SIP-protected DoH DNS + `NonRemovableSystemExtensions` locking Santa + PPPC Full Disk Access + Chrome/Brave/Edge/Firefox `DnsOverHttpsMode=off`)
   - Browser policies (`URLBlocklist`, optional SafeSearch, No Incognito, and optional force-installed ML NSFW Shield)
   - Optional Safari built-in adult content filter
6. Verify: `sudo profiles remove -identifier dev.noescape.macos.base` **fails** (protected by SIP), and `santactl status` shows synced `MONITOR` mode pointing at your `*.workers.dev/santa/` endpoint.
7. **Hardening (optional Stage 2):** Uninstall third-party VPN apps, demote your daily login to a **Standard (non-Admin)** user, timelock the separate Admin account password, and enable Apple Silicon **Recovery Lock**.

---

## Step 3: iPhone & iPad — Supervised Mode (~45 min one-time)

> **Requires Path 2 (Apple MDM):** If you deployed via 1-click Quick Start or `--quick`, run `./scripts/setup.sh --add-mdm` first so your Worker can sign iOS/iPadOS enrollment profiles and send APNs wakes.

### Why Apple Requires a One-Time USB Plug-In

Apple intentionally blocks websites, downloaded profiles, and App Store apps from silently putting someone’s iPhone or iPad into **Supervised Mode** (which disables the DNS, VPN, clock, and Settings off-switches). Without a paid corporate LLC + Apple Business Manager account, plugging your device into a Mac once with Apple’s free **Apple Configurator** app is how Apple lets you prove physical ownership and turn on Supervised Mode. Preparing the device resets it briefly, and **restoring your backup immediately afterward brings back all of your apps, photos, messages, and logins while keeping Supervised Mode active**.

### Prerequisites Checklist

- [ ] A **Mac** with free **Apple Configurator** installed from the Mac App Store *(Windows does not have Apple Configurator)*.
- [ ] A reliable **USB cable** to connect your iPhone or iPad to the Mac.
- [ ] **Find My temporarily turned off** during preparation: on your iPhone/iPad, open **Settings → [Your Name] → Find My → Find My iPhone → Off**. *(You will turn Find My right back on in Step 4.)*
- [ ] A **fresh backup** via **Finder** (encrypted local backup recommended so saved passwords and Health data restore too) or **iCloud**.

### 5-Step Supervision & Enrollment Flow

1. **Back up your iPhone or iPad:** Connect to your Mac and create an encrypted local backup in **Finder** (fastest), or confirm a fresh **iCloud** backup in Settings. Turn off **Find My** temporarily before unplugging or starting Prepare.
2. **Download your enrollment profile:** Open your No Escape dashboard → **Devices → Add Device**, set Platform to **iPhone / iPad**, enter a device name, and click **Download Profile** to save `no-escape-mdm-enroll-<name>.mobileconfig` on your Mac.
3. **Prepare in Apple Configurator (USB):** Connect your iPhone/iPad to your Mac via USB, open **Apple Configurator**, select your device, and click **Prepare** → **Manual Configuration**:
   - **Check** `Supervise devices`
   - **Uncheck** `Allow devices to pair with other computers` *(recommended extra hardening so another computer cannot sideload or alter profiles over USB)*
   - Select or create your local Organization *(creates the Apple Configurator supervision identity `.p12` — back it up or timelock it in Stage 2)*
   - Attach your downloaded `no-escape-mdm-enroll-<name>.mobileconfig` during the Prepare wizard *(or install it right after Setup Assistant via **Add → Profiles** or AirDrop/Safari)*
   - Complete Prepare. Apple Configurator resets the device and marks it Supervised.
4. **Restore your backup:** When your iPhone/iPad boots into Setup Assistant, choose **Restore from Mac or PC** (Finder) or **Restore from iCloud Backup**. All of your apps, photos, chats, and logins return while **Supervised Mode remains intact**. Once restore finishes, turn **Find My** back on. *(If you did not attach `no-escape-mdm-enroll-<name>.mobileconfig` during Prepare, install it now and approve it in **Settings → General → VPN & Device Management**.)*
5. **Verify in Settings:** Open **Settings → General → VPN & Device Management** on your iPhone/iPad and confirm:
   - Your device shows **`Supervised`** at the top of Settings, and the No Escape MDM profile shows **`Verified`** and **`Cannot Be Removed`**.
   - Once online, your Cloudflare Worker wakes the device automatically via APNs and pushes:
     - Non-removable Encrypted DoH DNS (`ProhibitDisablement = true`, active on Wi-Fi + 5G/LTE)
     - `allowVPNCreation = false`, `forceAutomaticDateAndTime = true`, `allowCloudPrivateRelay = false`, `allowEraseContentAndSettings = false`
     - `InstalledApplicationList` → inspect exact Bundle IDs directly in No Escape **Blocklists** / **Devices**
     - Dynamic `blockedAppBundleIDs` → blocked apps vanish from the Home Screen during active focus sessions and reappear afterward with all logins and data preserved.

### Supervised Mode Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| **Apple Configurator fails during Prepare** *(Activation Lock / erase error)* | **Find My** is still turned on. | Turn off **Settings → [Your Name] → Find My → Find My iPhone**, retry **Prepare**, and turn **Find My** back on after restoring your backup. |
| **Backup restore prompt skipped or passwords missing after restore** | Setup Assistant skipped restore, or Finder backup was unencrypted. | Choose **Restore from Mac or PC** (or **iCloud**) during Setup Assistant — restoring onto a Supervised device preserves Supervision. Check **Encrypt local backup** in Finder before Step 1 so passwords and Health data restore. |
| **Profile installed, but DNS / blocked apps do not update right away** | Device has no Wi-Fi/cellular yet, has not been opened after reboot, or APNs wake is pending. | Confirm internet connectivity on the device, open **Devices → Sync All** in your No Escape dashboard, wait 30–60 seconds, and verify `GET /api/status` reports `apple_mdm_ready: true` and `has_push_token: true` for the device. |

---

## Step 4: Windows Lockdown — Zero Wipe (~5 min)

1. In your No Escape dashboard, go to **Devices → Add Device**, select **Windows PC**, and download your pre-filled PowerShell lockdown script — or run `scripts/windows-lockdown.ps1` directly as Administrator:
   ```powershell
   .\scripts\windows-lockdown.ps1 -ServerHost "no-escape.<your-subdomain>.workers.dev"
   ```
   *(Pass `-ExtensionId "<32-char-id>"` only if you built and uploaded the optional CRX3 shield below.)*
2. Set Windows Encrypted DNS (DoH) to your Cloudflare Zero Trust Gateway DoH URL (recommended for unlimited daily queries) or `https://no-escape.<your-subdomain>.workers.dev/dns-query/windows`.
3. For Stage 2 hardening, switch your daily login to a Standard (non-Admin) account and timelock the Administrator password.

---

## Step 5: Android — Enterprise Device Owner (DPC) (~5 min)

> **Works immediately on Path 1 (Quick Start):** Android Device Owner requires **zero Apple certificates** and runs directly against your Cloudflare Worker's `/api/android/*` endpoints.

In your No Escape dashboard, open **Devices → Add Device**, choose **Android (Device Owner)**, enter a device name (e.g. `pixel-9`), and click **Register Android Device**. Then choose one of the three setup paths:

### Path A — Zero Wipe via ADB (~5 min, Recommended)

1. On your Android device, enable **Developer Options** and **USB Debugging**, then temporarily remove all Google and work accounts under **Settings → Accounts** *(Android requires zero accounts on the device to grant Device Owner without a factory reset; you can sign right back into all accounts in Step 3)*.
2. Connect your phone via USB, click **Download Setup Script (.sh)** in your dashboard (served from `/api/android/setup-script/:deviceId`), and run it:
   ```bash
   chmod +x no-escape-android-setup-<device-id>.sh
   ./no-escape-android-setup-<device-id>.sh
   ```
   The script installs `no-escape-dpc-release.apk`, runs `adb shell dpm set-device-owner com.noescape.dpc/.NoEscapeDeviceAdminReceiver`, and configures your Worker URL and device bearer token via `adb shell am broadcast -a com.noescape.dpc.CONFIGURE --es server_url ... --es device_token ...`.
3. Sign back into your Google and work accounts in **Settings → Accounts**. Your Android device will immediately check in (`POST /api/android/checkin`) and show **Device Owner: Active** in the dashboard.

### Path B — Factory Reset 6-Tap QR Provisioning (~10 min)

1. On a freshly factory-reset Android phone, tap the **Welcome** screen **6 times** to launch Android Enterprise QR provisioning.
2. In your No Escape dashboard, open your Android device and copy the JSON payload from `GET /api/android/provisioning-qr/:deviceId` (or encode it into a QR code).
3. Scan the QR code. Android downloads `no-escape-dpc-release.apk`, grants Device Owner automatically, and passes `server_url` + `device_token` in `PROVISIONING_ADMIN_EXTRAS_BUNDLE`.

### Fallback — Private DNS / DoH (~1 min, No ADB Required)

If you only want encrypted DNS domain blocking without Device Owner app hiding, open **Settings → Network & internet → Private DNS** and set **Private DNS provider hostname** to your Cloudflare Zero Trust Gateway hostname (`<id>.cloudflare-gateway.com`), or configure your Worker DoH URL (`https://<worker-host>/dns-query/<device-id>`).

---

## Step 6 (Optional): Self-Hosted Local ML NSFW Browser Shield (CRX3)

> **Completely optional:** No Escape works out of the box without building a CRX3. Built-in iOS/Safari adult filters, SafeSearch, No-Incognito, and Cloudflare Zero Trust Gateway's Adult Themes filter require zero extension packaging.

If you also want the forced on-device TFJS WASM image/video NSFW shield in Chrome/Brave/Edge (zero cloud uploads):

1. Pack and sign the extension locally (the compiled `.crx` is intentionally not committed in Git because your RSA signing key and Worker hostname are unique to your deployment):
   ```bash
   mkdir -p pki ext
   python3 scripts/pack-crx3.py extension/ pki/ext.key ext/no-escape-shield.crx \
     --host no-escape.<your-subdomain>.workers.dev
   ```
   Copy the 32-character `EXT_ID` printed by the script.
2. Upload the packed `.crx` to your Cloudflare R2 bucket:
   ```bash
   cd worker
   npx wrangler r2 object put no-escape-assets/no-escape-shield.crx \
     --file ../ext/no-escape-shield.crx \
     --content-type application/x-chrome-extension \
     --remote
   ```
3. Save the 32-character `EXT_ID` via `PUT /api/settings` (`{"browser_extension_id": "<EXT_ID>", "adult_shield_enabled": true}` with header `X-No-Escape-Token: <ADMIN_TOKEN>`). MDM automatically serves `/ext/updates.xml` and `/ext/no-escape-shield.crx` from R2.

---

## Step 7 (Optional Stage 2): Zero-Backdoor `drand` Timelock

Only enter Stage 2 after testing Stage 1 cleanly for at least a week. Once sealed, **nobody — including you — can decrypt your recovery files until the target `drand` Quicknet round arrives**.

**Custom duration or exact date/time:** `30d` (1 month) is only an example duration. [`drand` Quicknet](https://drand.love/) (`dee` / `tle`) supports **any custom duration** (`24h`, `7d`, `30d`, `90d`, `1y`, etc.) **or an exact target date/time** (for example an RFC 3339 timestamp with `dee`, down to 3-second Quicknet round precision).

### Default Cloudflare Workers Stack (No VM, No SSH)

On the default Cloudflare Workers stack, there is no Linux VM or SSH key. Instead:

1. Make sure No Escape runs on a **separate dedicated free Cloudflare account** (never your personal dev account), and enable `append_only_mode` via `PUT /api/settings` (`{"append_only_mode": true}` with header `X-No-Escape-Token: <ADMIN_TOKEN>`) so rules cannot be loosened or deleted via API.
2. Gather your emergency recovery secrets into one local archive (for example `recovery-secrets.tar.gz`):
   - Your **dedicated No Escape Cloudflare account password + 2FA recovery codes**
   - Your **Mac Admin password** (and Windows Administrator password, if used)
   - Your **Apple Configurator supervision `.p12`** (plus `pki/ca.crt`, `pki/ca.key`, and `ADMIN_TOKEN` backup if desired)
3. Timelock-encrypt the archive with either free open-source tool — **`dee`** (`cargo install dee`) or **`tle`** (`brew install drand/tap/tle`):
   ```bash
   # Option A: dee — pass any duration (24h, 7d, 30d, 90d, 1y) OR an exact RFC 3339 date/time
   dee crypt -e -r 30d -o recovery-secrets.tar.gz.tlock.age recovery-secrets.tar.gz
   # Exact date/time example:
   # dee crypt -e -r 2027-01-15T09:00:00Z -o recovery-secrets.tar.gz.tlock.age recovery-secrets.tar.gz

   # Option B: tle on drand Quicknet — pass any duration (-D 24h, 7d, 30d, 90d, 1y)
   tle --chain 52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971 \
     -D 30d -o recovery-secrets.tar.gz.tlock.age recovery-secrets.tar.gz
   ```
4. Verify early decryption fails (`dee crypt -d recovery-secrets.tar.gz.tlock.age` or `tle -d recovery-secrets.tar.gz.tlock.age` must error), back up `recovery-secrets.tar.gz.tlock.age` to multiple cloud drives, and securely wipe the plaintext copies (`rm -P` on macOS or `shred -u` on Linux).
5. When your chosen duration or target date arrives, decrypt with:
   ```bash
   dee crypt -d recovery-secrets.tar.gz.tlock.age -o recovery-secrets.tar.gz
   # or:
   tle -d recovery-secrets.tar.gz.tlock.age -o recovery-secrets.tar.gz
   ```

### Optional Legacy Linux VM Stack (SSH Key Helper)

If you self-host the optional Rust server on a dedicated Linux VPS instead of Cloudflare Workers, [`scripts/lock-root-key.sh`](../scripts/lock-root-key.sh) generates a fresh Ed25519 SSH keypair and timelocks the private key for any duration you pass (replace `30d` with `24h`, `7d`, `90d`, `1y`, etc.):

```bash
./scripts/lock-root-key.sh 30d ./timelock-bundle
```

---

## Appendix: Optional Legacy Linux VPS Deployment (Rust Binary)

If you explicitly prefer self-hosting on your own Linux VPS instead of Cloudflare Workers, the single-binary Rust server remains in `src/` alongside `deploy/install-vm.sh` and `deploy/no-escape.service`:

1. Copy `config/policy.example.toml` to `config/policy.toml` and edit `server_hostname` + schedules.
2. Run `cargo build --release && sudo ./deploy/install-vm.sh`, place `apns.pem` + `apns.key` in `/opt/no-escape/pki/`, and expose `http://127.0.0.1:8443` over HTTPS (e.g., Cloudflare Tunnel with a WAF Skip rule for Apple MDM/Santa clients).
3. Use `./no-escape generate-profiles` to generate `.mobileconfig` files locally.
