# Focus Fortress ($0 Pure Self-Hosted) — Enrollment & Hardening Guide

Total ongoing cost: **$0/month, $0 upfront**.

## Architecture Overview
One lean Rust binary (`focus-fortress`) runs on a **dedicated Oracle Cloud Always-Free VM** behind **Cloudflare Tunnel** (either on your own domain or fronted by a free `*.workers.dev` Worker proxy — no purchased domain required) and speaks all 5 protocols:
1. **Scheduled Encrypted DoH DNS** (`/dns-query/{device}`): Enforces recurring focus schedules in your IANA timezone, merges 500k+ auto-refreshed open-source adult/NSFW DNS feed domains when enabled, blocks Apple Private Relay + browser DoH canaries, clamps scheduled-domain TTLs to **30s**, and always preserves Apple APNs/MDM infra during full-internet blackout windows.
2. **Native Apple MDM Server** (`/mdm/checkin`, `/mdm/connect` + APNs HTTP/2 Push): Dynamically pushes/removes `blockedAppBundleIDs` on Supervised iPhone & iPad so distracting apps vanish during focus hours and reappear during your dedicated free window (logins/data 100% preserved).
3. **Open-Source Santa Sync Server** (`/santa/*`): Syncs with free **North Pole Security Santa** on macOS (locked via MDM `NonRemovableSystemExtensions` so even `sudo` cannot kill or uninstall it) to block local desktop apps during scheduled sessions while keeping dev tools working.
4. **On-Device ML NSFW Browser Shield** (`/ext/updates.xml`, `/ext/focus-fortress-shield.crx`): Self-hosted signed CRX3 Chrome/Brave/Edge extension running TFJS WASM MobileNetV2Mid locally with zero cloud image uploads, force-installed via MDM/Group Policy.
5. **Tighten-Only / Append-Only Control Plane** (`/` & `/api/*`): Add domains, URL patterns, apps, new devices, or start locked ad-hoc sessions anytime; removing anything requires the narrow weekly edit window, a mandatory **48-hour cooldown**, or is disabled completely when `append_only_mode = true`.

---

## Step 1: Dedicated Free Cloud Host + HTTPS Endpoint (~10 min)
> **Important for zero self-bypass:** Deploy on a **separate Oracle Cloud Always-Free VM** (NOT your daily dev VM where you keep root SSH), so locking the Focus VM's SSH key never interferes with your work.

1. Copy `config/policy.example.toml` to `config/policy.toml` and customize your blocklists, schedules, and optional `[allowed_system_extensions]`.
2. Build and install via `cargo build --release && sudo ./deploy/install-vm.sh` on the Focus VM.
3. Expose `http://127.0.0.1:8443` over HTTPS using **either**:
   - **Option A (Own domain + Cloudflare Tunnel):** Point `focus.<yourdomain>` → `http://127.0.0.1:8443`, and add a Cloudflare WAF **Skip** rule for that hostname so Bot Fight Mode never challenges Apple's `mdmclient` / `profiled` / `santasyncservice`.
   - **Option B ($0 Zero-Domain via Cloudflare Workers):** Run a Cloudflare Tunnel on a random tunnel origin and proxy requests through a free `https://<your-worker>.workers.dev` reverse proxy Worker forwarding method, path, headers (including `Mdm-Signature`), and raw body bytes transparently.
4. Set `server_hostname = "<your-public-host>"` in `/opt/focus-fortress/config/policy.toml`.

---

## Step 2: Free Apple MDM APNs Push Certificate (~3 min)
Apple requires a free MDM Push Certificate (renewed once per year) to wake iPhone/iPad/Mac over cellular/Wi-Fi at schedule boundaries:
1. Create a free Apple MDM Push CSR (via your Apple Developer account or `mdmcert.download` free signed vendor CSR).
2. Upload the CSR at **[identity.apple.com/pushcert](https://identity.apple.com/pushcert)** (free with your Apple ID) and download `MDM_..._Certificate.pem`.
3. Place `apns.pem` and `apns.key` in `/opt/focus-fortress/pki/` and verify the topic:
   ```bash
   ./focus-fortress verify-apns --cert pki/apns.pem
   # Output: APNs MDM Topic: com.apple.mgmt.External.xxxxxxxx-xxxx-...
   ```
4. (Optional) Pack the local ML NSFW browser shield with your public hostname:
   ```bash
   python3 scripts/pack-crx3.py extension/ /opt/focus-fortress/pki/ext.key /opt/focus-fortress/ext/focus-fortress-shield.crx \
     --host <your-public-host>
   ```
   Copy the printed `EXT_ID` into `[adult_block] browser_extension_id` in `config/policy.toml`.
5. Generate all signed device identities & `.mobileconfig` profiles in one command:
   ```bash
   ./focus-fortress generate-profiles \
     --config config/policy.toml \
     --host <your-public-host> \
     --apns-topic com.apple.mgmt.External.xxxxxxxx \
     --pki-dir /opt/focus-fortress/pki \
     --out ./generated-profiles
   ```

---

## Step 3: macOS — Zero Wipe (~10 min)
1. Extract exact Santa identifiers for your local Mac desktop apps:
   ```bash
   ./scripts/mac-inspect-apps.sh /Applications/Discord.app /Applications/Telegram.app
   ```
   Paste the output into `config/policy.toml` under `[blocklists.desktop_apps]`.
2. Install free open-source **North Pole Security Santa** (`https://github.com/northpolesec/santa/releases`, `.pkg` installer).
3. Double-click `00-mdm-enroll-macos.mobileconfig` → **System Settings → General → Device Management** → Install & Approve.
4. Your Focus Server automatically pushes:
   - `01-macos-sip-locked-base` (SIP-protected DoH DNS + `NonRemovableSystemExtensions` locking Santa + PPPC Full Disk Access + Chrome/Brave/Edge/Firefox `DnsOverHttpsMode=off`)
   - `02-macos-browsers-current` (scheduled `URLBlocklist` + optional SafeSearch, No Incognito, and force-installed local ML NSFW Shield)
   - `03-macos-safari` (optional built-in Safari adult content filter)
5. Verify: `sudo profiles remove -identifier dev.focusfortress.macos.base` **fails** (protected by SIP), and `santactl status` shows synced `MONITOR` mode.
6. **Bulletproof macOS hardening:** Uninstall third-party VPN apps, demote your daily login to a **Standard (non-Admin)** user, timelock the separate Admin account password, and enable Apple Silicon **Recovery Lock**.

---

## Step 4: iPhone & iPad — Supervised Mode (~45 min one-time)
Apple requires Supervised Mode to disable VPN/DNS/Settings toggles at the OS level:
1. Back up your iPhone (and iPad) via **Finder** (encrypted local backup) or **iCloud** first.
2. Open free **Apple Configurator** (Mac App Store) on your Mac and connect your iPhone/iPad via USB.
3. Click **Prepare** → **Manual Configuration**:
   - Check **Supervise devices**
   - Uncheck *Allow devices to pair with other computers* for extra hardening
   - Install `01-iphone-supervised-base.mobileconfig` (or `01-ipad-supervised-base.mobileconfig`) via Configurator so the base DNS + anti-bypass restrictions are USB-locked (`PayloadRemovalDisallowed = true`), then install `00-mdm-enroll-iphone.mobileconfig` / `00-mdm-enroll-ipad.mobileconfig`.
4. Restore your backup/iCloud data. Once connected, your Focus Server automatically pushes:
   - Non-removable DoH DNS (`ProhibitDisablement = true`, works on Wi-Fi + 5G/LTE)
   - `allowVPNCreation = false`, `forceAutomaticDateAndTime = true`, `allowCloudPrivateRelay = false`, `allowEraseContentAndSettings = false`
   - `InstalledApplicationList` → open your Focus Fortress dashboard to inspect exact Bundle IDs on your device
   - Dynamic `blockedAppBundleIDs` → blocked apps automatically vanish during focus sessions and return during your free window

---

## Step 5: Windows Lockdown (~5 min)
Run PowerShell as Administrator:
```powershell
.\scripts\windows-lockdown.ps1 -FocusHost "<your-public-host>" -ExtensionId "<optional-32-char-crx-id>"
```
Then set Windows Encrypted DNS (DoH) to `https://<your-public-host>/dns-query/windows`, switch your daily login to a Standard (non-Admin) account, and timelock the Administrator password.

---

## Step 6: Lock the Focus VM's Root Key for $0 (Zero Self-Bypass)
Once everything is verified working for 24–72 hours:
```bash
./scripts/lock-root-key.sh 30d ./timelock-key
```
1. Put `timelock-key/focus_vm_ed25519.pub` into the Focus VM's `~/.ssh/authorized_keys` (removing your everyday SSH key).
2. Back up `timelock-key/focus_vm_ed25519.tlock.age` to multiple cloud drives.
3. Shred the plaintext `timelock-key/focus_vm_ed25519` private key.
4. Decryption is cryptographically impossible until the `drand` Quicknet round arrives 30 days later.
