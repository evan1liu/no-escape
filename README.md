# Focus Fortress ($0 Pure Self-Hosted)

A single-binary Rust server that replaces paid focus blockers (Freedom.to, Tech Lockdown, Cold Turkey) with **OS-level, bypass-resistant enforcement** across **iPhone, iPad, macOS, and Windows** for **$0/month, $0 upfront**.

## How It Works (Architecture)

```text
  iPhone / iPad (Supervised)       macOS (SIP + Santa)         Windows (HKLM Policy + Firewall)
             │                              │                                │
             ├──── Encrypted DoH DNS ───────┼─────────── Encrypted DoH ──────┤
             ├──── Apple MDM + APNs ────────┤                                │
             │                              ├── North Pole Santa Sync ───────┤
             │                              └── Forced Local ML CRX3 ────────┘
             ▼
  Cloudflare Tunnel / Free *.workers.dev Proxy (HTTPS, $0)
             ▼
  focus-fortress (Single Rust Binary + SQLite on Always-Free Cloud VM)
   ├─ /dns-query/{device}    RFC 8484 DoH + 30s TTL clamping + 500k+ NSFW feed cache
   ├─ /mdm/checkin & connect Native Apple MDM + CMS signature check + HTTP/2 APNs wakes
   ├─ /santa/*               North Pole Security Santa sync (EndpointSecurity app blocks)
   ├─ /ext/*                 Self-hosted signed CRX3 local TFJS WASM NSFW vision shield
   └─ / & /api/*             Tighten-only / append-only control plane (48h cooldown lock)
```

## The 5 Enforcement Layers

| Layer | Platforms | Mechanism | Why You Can't Just Toggle It Off |
|---|---|---|---|
| **1. Encrypted DoH DNS + NSFW Feeds** | iPhone, iPad, macOS, Windows | `com.apple.dnsSettings.managed` (`ProhibitDisablement=true`) + `/dns-query/{device}` + auto-refreshed OISD/StevenBlack feeds | Toggle removed on Supervised iOS/iPadOS; SIP-protected on macOS. Clamps scheduled-domain TTLs to 30s so blocks snap shut quickly; blocks iCloud Private Relay & browser DoH canaries (`mask.icloud.com`, `use-application-dns.net`) while always keeping Apple APNs/time/OCSP reachable. |
| **2. Native Apple MDM + APNs Push** | iPhone, iPad, macOS | Built-in Apple MDM server (`PUT /mdm/checkin`, `/mdm/connect`, OpenSSL CMS `Mdm-Signature` verification) + HTTP/2 APNs push wakes | Reconciler runs every 15s and dynamically pushes/removes `blockedAppBundleIDs` on schedule so distracting iOS apps vanish during focus hours and reappear during free windows (logins/data preserved). Locks `allowVPNCreation=false`, `forceAutomaticDateAndTime=true`, `allowEraseContentAndSettings=false`, `allowCloudPrivateRelay=false`, and built-in adult web filtering. |
| **3. Kernel-Level macOS App Blocking** | macOS | Open-source **North Pole Security Santa** (`POST /santa/*`) + MDM `NonRemovableSystemExtensions` + PPPC | Santa hooks macOS EndpointSecurity to deny blocked SigningIDs/TeamIDs/SHA-256 binaries before execution. Locked via `NonRemovableSystemExtensions` so `sudo kill` and `systemextensionsctl uninstall` fail under SIP. Runs in `MONITOR` mode so local dev tools (`cargo`, `rustc`, compilers, IDEs) keep working cleanly. |
| **4. On-Device ML NSFW Browser Shield** | macOS, Windows (Chrome, Brave, Edge) + Safari Filter | Self-hosted signed CRX3 extension (`extension/`) running **TensorFlow.js WASM + MobileNetV2Mid** 100% locally in an offscreen document + Safari `com.apple.familycontrols.contentfilter` | Force-installed via MDM (`ExtensionInstallForcelist` + `IncognitoModeAvailability=1`) with zero cloud image uploads. Fail-closed blur-before-paint on social/search hosts, scrubs blocked DOM `src`/`srcset`/`poster` attributes so DevTools edits cannot unblur, and samples video frames every 1.5s. |
| **5. Tighten-Only / Append-Only Control Plane** | Cloud VM | SQLite audit log + `append_only_mode` / 48h cooldown + `drand` Quicknet timelocked root SSH key (`scripts/lock-root-key.sh`) | Adding new sessions, blocked domains/URLs/apps, and enrolling new devices (`/api/enroll/device`) is always instant. Stopping an active session early is rejected (`423 Locked`), and loosening waits 48 hours (or is disabled completely in `append_only_mode`). |

## Security Model & How to Make It Truly Bulletproof

Software-only blockers fail because **you are root/admin on both your device and your blocker**. True unbypassability comes from separating daily-use privileges from administrative privileges across **five boundaries**:

1. **Server & Tunnel Isolation (Most Important):** Run `focus-fortress` on a **dedicated Always-Free VM** separate from your everyday dev server. Lock its root SSH key with `drand` timelock encryption (`scripts/lock-root-key.sh` — mathematically un-decryptable until the target date) and hand Cloudflare account recovery/2FA to a trusted accountability partner (or timelock it too). Keep only the append-only web dashboard token for adding blocks/devices.
2. **iOS / iPadOS Supervision:** USB Supervision via free Apple Configurator locks `ios.base` (DoH DNS + no VPN + no clock change + no Settings erase) with `PayloadRemovalDisallowed=true`. Note two Apple OS limits on personal devices:
   - On manual (non-ADE/ABM) enrollment, iOS requires `PayloadRemovalDisallowed=false` on the outer MDM enrollment profile itself (leaving `ios.base` permanently stuck, while MDM-pushed dynamic profiles could be removed). To lock even the MDM enrollment profile and survive a physical USB DFU factory wipe, enroll via **Apple Business Manager (ABM) + Automated Device Enrollment (ADE)** (`is_mdm_removable=false`, requires a registered business/DUNS).
   - Otherwise, timelock or delete the Apple Configurator Supervision Identity `.p12` and disable host pairing (`allowHostPairing=false`) after setup.
3. **macOS Hardening (Closing Admin Loopholes):**
   - **Demote your daily macOS login to a Standard (non-Admin) account** and lock the separate Admin account's password with `drand` timelock (or a trusted partner). Without Admin, clicking `−` on the manual MDM enrollment profile in System Settings, running `sudo`, and installing rogue browsers/VPNs are all blocked.
   - **Enable Apple Silicon Recovery Lock** (via MDM `SetRecoveryLock`) and timelock the recovery password so you cannot boot into macOS Recovery to disable SIP.
   - **Remove third-party VPN apps** and block VPN clients / unmanaged browsers via Santa `TEAMID`/`SIGNINGID` rules (`AllowUserOverrides=false` already blocks new VPN system extensions).
4. **Windows Hardening:** Run `scripts/windows-lockdown.ps1` (locks Chrome/Edge/Brave/Firefox HKLM policies + forces the local ML extension + blocks outbound raw DNS ports 53/853), point Windows Encrypted DNS to `/dns-query/windows`, then move your daily login to a **Standard user** and timelock the Administrator + UEFI passwords.
5. **Secondary Devices:** Any unenrolled spare phone, tablet, or laptop is an immediate bypass. Use the dashboard's **Add New Device** (`POST /api/enroll/device`) to enroll every device you own.

## Quick Start

```bash
# 1. Copy the example policy and customize your domains, apps, timezone, and schedules
cp config/policy.example.toml config/policy.toml

# 2. Run unit tests & full 5-suite end-to-end verification
cargo test
cargo build --release
./scripts/verify-e2e.sh

# 3. Simulate any timestamp against your schedules
cargo run -- status --config config/policy.toml --at "2026-12-17 17:30"
cargo run -- status --config config/policy.toml --at "2026-12-17 19:00"
cargo run -- status --config config/policy.toml --at "2026-12-17 02:30"

# 4. (Optional) Pack the on-device ML NSFW browser shield with YOUR hostname
python3 scripts/pack-crx3.py extension/ pki/ext.key ext/focus-fortress-shield.crx \
  --host focus.yourdomain.com
# Paste the printed EXT_ID into config/policy.toml -> [adult_block] browser_extension_id

# 5. Generate all Apple .mobileconfig profiles (iPhone, iPad, macOS + PKCS#12 MDM enrollment)
cargo run -- generate-profiles \
  --config config/policy.toml \
  --host focus.yourdomain.com \
  --apns-topic com.apple.mgmt.External.<your-uid> \
  --out ./generated-profiles

# 6. Run the unified server
cargo run --release -- serve --config config/policy.toml --bind 127.0.0.1:8443
```

See [deploy/ENROLLMENT_GUIDE.md](deploy/ENROLLMENT_GUIDE.md) for the complete step-by-step setup (Always-Free Cloud VM, zero-domain Cloudflare Tunnel / `*.workers.dev` proxy, free Apple APNs Push Certificate, macOS zero-wipe enrollment, iPhone/iPad Supervised Mode, Windows lockdown, and `drand` timelock).

## License

MIT — see [LICENSE](LICENSE).
