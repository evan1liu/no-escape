# Focus Fortress ($0 Self-Hosted on Cloudflare) — Enrollment & Hardening Guide

Total ongoing cost: **$0/month, $0 upfront** — runs **100% on your own free Cloudflare account** (Workers + D1 + R2 + native mTLS APNs), with **zero VPS or Oracle VM required**.

## Architecture Overview

Your private Cloudflare Worker (`https://focus-fortress.<your-subdomain>.workers.dev`) handles all five enforcement planes natively:

1. **Scheduled Encrypted DoH DNS** (`/dns-query/{device}` or **Cloudflare Zero Trust Gateway Free**): Enforces recurring, instant, and permanent focus sessions in your IANA timezone, blocks Apple Private Relay + browser DoH canaries, clamps scheduled-domain TTLs to **30s**, and always preserves Apple APNs/MDM infrastructure during full-internet blackout windows.
2. **Native Apple MDM Server** (`/mdm/checkin`, `/mdm/connect` + native Cloudflare mTLS APNs HTTP/2 Push): Dynamically pushes and removes `blockedAppBundleIDs` on Supervised iPhone & iPad so distracting apps vanish during focus sessions and return afterward with logins/data intact.
3. **Open-Source Santa Sync Server** (`/santa/*`): Syncs every 60 seconds with free **North Pole Security Santa** on macOS (locked via MDM `NonRemovableSystemExtensions` so even `sudo` cannot kill or unload it) to block desktop apps while keeping dev tools working.
4. **Optional On-Device ML NSFW Browser Shield** (`/ext/updates.xml`, `/ext/focus-fortress-shield.crx` from R2): Self-hosted signed CRX3 Chrome/Brave/Edge extension running TFJS WASM MobileNetV2Mid locally with zero cloud image uploads, force-installed via MDM/Group Policy.
5. **Tighten-Only / Append-Only Control Plane** (`/` & `/api/*`): Create reusable **Blocklists** and start instant, recurring, or permanent **Sessions**. Active locked sessions cannot be stopped early or loosened; adding new targets still takes effect immediately.

---

## Step 1: Deploy to Your Own Free Cloudflare Account (~5 min, $0)

> **Important if you plan to use Stage 2 Zero-Backdoor Lockout later:** Create a **separate dedicated free Cloudflare account** solely for Focus Fortress so timelocking its recovery codes never locks you out of your personal dev account.

Follow [worker/README.md](../worker/README.md) to:
1. Create your free D1 database (`focus-fortress`) and R2 bucket (`focus-fortress-assets`).
2. Obtain a free Apple MDM Push Certificate (`apns.pem` + `apns.key`) via [mdmcert.download](https://mdmcert.download) + [identity.apple.com/pushcert](https://identity.apple.com/pushcert) (renews once per year with any free Apple ID) and upload it via `npx wrangler mtls-certificate upload`.
3. Generate your private MDM CA (`ca.crt` + `ca.key`), initialize `schema.sql`, upload `MDM_CA_CERT`, `MDM_CA_KEY`, and `ADMIN_TOKEN` via `wrangler secret put`, and run `npx wrangler deploy`.
4. *(Recommended for 3+ devices)* Connect **Cloudflare Zero Trust Gateway Free** in **Settings** for unlimited daily DNS queries + built-in Adult Themes filtering so heavy DoH traffic never hits Workers Free's 100k requests/day cap.

> **Back up your PKI offline:** Cloudflare Worker secrets and mTLS bindings are write-only and cannot be downloaded back. Keep an encrypted backup of `apns.pem`, `apns.key`, `ca.crt`, and `ca.key` before deleting local setup copies.

---

## Step 2: macOS — Zero Wipe (~10 min)

1. *(Optional)* Extract exact Santa identifiers for any Mac desktop apps you want to block:
   ```bash
   ./scripts/mac-inspect-apps.sh /Applications/Discord.app /Applications/Telegram.app
   ```
   Add the printed Team ID / Signing ID / CDHash rules to a Blocklist in your Focus Fortress dashboard.
2. Install free open-source **North Pole Security Santa** ([github.com/northpolesec/santa/releases](https://github.com/northpolesec/santa/releases), `.pkg` installer).
3. Open your Focus Fortress dashboard (`https://focus-fortress.<your-subdomain>.workers.dev/`) → **Devices → Add Device → macOS** to download your signed `00-mdm-enroll-<name>.mobileconfig` (generated in-Worker using your private MDM CA).
4. Double-click `00-mdm-enroll-<name>.mobileconfig` → **System Settings → General → Device Management** → Install & Approve.
5. Within ~60 seconds, your Worker automatically pushes:
   - `dev.focusfortress.macos.base` (SIP-protected DoH DNS + `NonRemovableSystemExtensions` locking Santa + PPPC Full Disk Access + Chrome/Brave/Edge/Firefox `DnsOverHttpsMode=off`)
   - Browser policies (`URLBlocklist`, optional SafeSearch, No Incognito, and optional force-installed ML NSFW Shield)
   - Optional Safari built-in adult content filter
6. Verify: `sudo profiles remove -identifier dev.focusfortress.macos.base` **fails** (protected by SIP), and `santactl status` shows synced `MONITOR` mode pointing at your `*.workers.dev/santa/` endpoint.
7. **Hardening (optional Stage 2):** Uninstall third-party VPN apps, demote your daily login to a **Standard (non-Admin)** user, timelock the separate Admin account password, and enable Apple Silicon **Recovery Lock**.

---

## Step 3: iPhone & iPad — Supervised Mode (~45 min one-time)

Apple requires Supervised Mode to disable VPN/DNS/Settings off-switches at the OS level:

1. Back up your iPhone (or iPad) via **Finder** (encrypted local backup) or **iCloud** first.
2. In your Focus Fortress dashboard, go to **Devices → Add Device → iOS / iPadOS** and download `00-mdm-enroll-<name>.mobileconfig`.
3. Open free **Apple Configurator** (Mac App Store) on your Mac and connect your iPhone/iPad via USB.
4. Click **Prepare** → **Manual Configuration**:
   - Check **Supervise devices**
   - Uncheck *Allow devices to pair with other computers* for extra hardening
   - Add your downloaded `00-mdm-enroll-<name>.mobileconfig` during supervision (or install it right after setup completes).
5. Restore your Finder/iCloud backup. Once online, your Cloudflare Worker automatically wakes the device via APNs and pushes:
   - Non-removable Encrypted DoH DNS (`ProhibitDisablement = true`, active on Wi-Fi + 5G/LTE)
   - `allowVPNCreation = false`, `forceAutomaticDateAndTime = true`, `allowCloudPrivateRelay = false`, `allowEraseContentAndSettings = false`
   - `InstalledApplicationList` → inspect exact Bundle IDs directly in your Focus Fortress **Blocklists** / **Devices** UI
   - Dynamic `blockedAppBundleIDs` → blocked apps vanish from the Home Screen during active focus sessions and reappear afterward with all logins preserved.

---

## Step 4: Windows Lockdown — Zero Wipe (~5 min)

1. In your Focus Fortress dashboard, go to **Devices → Add Device → Windows** to download your pre-filled PowerShell lockdown script (or run `scripts/windows-lockdown.ps1` directly as Administrator):
   ```powershell
   .\scripts\windows-lockdown.ps1 -FocusHost "<your-worker-subdomain>.workers.dev"
   ```
   *(Pass `-ExtensionId "<32-char-id>"` only if you built and uploaded the optional CRX3 shield below.)*
2. Set Windows Encrypted DNS (DoH) to your Cloudflare Gateway DoH URL (recommended) or `https://<your-worker-subdomain>.workers.dev/dns-query/windows`.
3. For Stage 2 hardening, switch your daily login to a Standard (non-Admin) account and timelock the Administrator password.

---

## Step 5 (Optional): Self-Hosted Local ML NSFW Browser Shield (CRX3)

> **Completely optional:** Focus Fortress works out of the box without building a CRX3. Built-in iOS/Safari adult filters, SafeSearch, No-Incognito, and Cloudflare Zero Trust Gateway's Adult Themes filter require zero extension packaging.

If you also want the forced on-device TFJS WASM image/video NSFW shield in Chrome/Brave/Edge (zero cloud uploads):

1. Pack and sign the extension locally (the compiled `.crx` is intentionally not committed in Git because your RSA signing key and Worker hostname are unique to your deployment):
   ```bash
   mkdir -p pki ext
   python3 scripts/pack-crx3.py extension/ pki/ext.key ext/focus-fortress-shield.crx \
     --host <your-worker-subdomain>.workers.dev
   ```
   Copy the 32-character `EXT_ID` printed by the script.
2. Upload the packed `.crx` to your Cloudflare R2 bucket:
   ```bash
   cd worker
   npx wrangler r2 object put focus-fortress-assets/focus-fortress-shield.crx \
     --file ../ext/focus-fortress-shield.crx \
     --content-type application/x-chrome-extension \
     --remote
   ```
3. Paste the 32-character `EXT_ID` into Focus Fortress **Settings → Browser Extension ID**, enable **Adult Content Shield**, and save. MDM automatically serves `/ext/updates.xml` and `/ext/focus-fortress-shield.crx` from R2.

---

## Step 6 (Optional Stage 2): Zero-Backdoor `drand` Timelock

Only enter Stage 2 after testing Stage 1 cleanly for at least a week:

```bash
./scripts/lock-root-key.sh 30d ./timelock-bundle
```

1. Enable `append_only_mode` in Focus Fortress **Settings** (disables loosening/deletion).
2. Timelock your dedicated Focus Cloudflare account recovery codes, Mac admin password, and Apple Configurator supervision `.p12` using [`drand` Quicknet](https://drand.love/) (`tlock`), back up the `.tlock.age` ciphertext to multiple cloud drives, and shred the plaintext copies.
3. Decryption is cryptographically impossible until the target `drand` round arrives.

---

## Appendix: Optional Legacy Linux VPS Deployment (Rust Binary)

If you explicitly prefer self-hosting on your own Linux VPS instead of Cloudflare Workers, the single-binary Rust server remains in `src/` alongside `deploy/install-vm.sh` and `deploy/focus-fortress.service`:

1. Copy `config/policy.example.toml` to `config/policy.toml` and edit `server_hostname` + schedules.
2. Run `cargo build --release && sudo ./deploy/install-vm.sh`, place `apns.pem` + `apns.key` in `/opt/focus-fortress/pki/`, and expose `http://127.0.0.1:8443` over HTTPS (e.g., Cloudflare Tunnel with a WAF Skip rule for Apple MDM/Santa clients).
3. Use `./focus-fortress generate-profiles` to generate `.mobileconfig` files locally.
