# No Escape ($0 Self-Hosted on Cloudflare)

*Spend more time on the valuable things in life.*

An open-source, OS-level focus blocker across **iPhone, iPad, Android, macOS, and Windows** that runs **100% on your own free Cloudflare account** — **no VPS, no Oracle VM, no Linux server, and no $40–$100/yr subscription**.

- **Visual Setup Guide:** **[no-escape.pages.dev](https://no-escape.pages.dev)** *(interactive walkthrough built in `site/`)*
- **1-Click Browser Deploy (Path 1 — 2-Minute Quick Start, zero Apple certs):**

  [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker)

- **1-Command Setup Wizard (interactive menu — Quick Start, Full Apple MDM, or upgrade):**
  ```bash
  git clone https://github.com/evan1liu/no-escape && cd no-escape && ./scripts/setup.sh
  ```

> **Self-hosted only:** Nobody hosts No Escape for you. Each user deploys their own private copy to their own free Cloudflare account (`*.workers.dev` + D1 + R2 + optional mTLS APNs) in 2–5 minutes, so your DNS queries, device tokens, and schedules never touch anyone else’s server.

## Quick Start ($0 on Your Own Free Cloudflare Account)

Start with **Path 1** if you want working blocks in 2 minutes without touching Apple certificates, or start directly with **Path 2** (or upgrade later with `--add-mdm`) for Supervised iPhone/iPad and SIP-locked Mac MDM.

### Path 1 — 2-Minute Quick Start (Zero Apple Certs)

Gives you **Encrypted DNS (DoH)**, **Cloudflare Zero Trust Gateway sync**, **Android Enterprise Device Owner (DPC)**, **macOS North Pole Security Santa sync**, and **Windows lockdown** immediately — no Apple Push Certificate or private CA required.

- **Option A (Browser, 1 click):** Click [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker). Powered by [`worker/wrangler.toml`](worker/wrangler.toml), Cloudflare automatically provisions your D1 database (`DB`) and R2 bucket (`ASSETS`), and the Worker auto-bootstraps its D1 schema via `ensureSchema(env.DB)` on the first request.
- **Option B (Terminal, 1 command):**
  ```bash
  ./scripts/setup.sh --quick
  ```
  *(Alias: `./scripts/setup.sh --dns-only`, or `npm --prefix worker run setup -- --quick`. Add `--dry-run` to preview every step without writing to Cloudflare or disk.)*

### Path 2 — Full Bulletproof Apple MDM Upgrade (Supervised iPhone/iPad & SIP-Locked Mac)

Adds your private MDM CA and free annual Apple Push Certificate (Cloudflare mTLS APNs) so iPhone, iPad, and macOS install non-removable MDM profiles (`ProhibitDisablement=true` on DoH DNS, dynamic `blockedAppBundleIDs` app hiding on iOS, and SIP-locked Santa on macOS).

- **Fresh full install:**
  ```bash
  ./scripts/setup.sh          # interactive menu (choose Quick Start, Full, or Add MDM)
  ./scripts/setup.sh --full   # direct Path 2 setup
  ```
- **Upgrade an existing 1-click browser deploy or Quick Start Worker** (adds Apple MDM without clobbering existing D1/R2 IDs or `ADMIN_TOKEN`):
  ```bash
  ./scripts/setup.sh --add-mdm
  ```

Run `./scripts/setup.sh --help` for all flags, or see [worker/README.md](worker/README.md) for how auto-bootstrap, DNS-only mode, `wrangler.jsonc` precedence, and manual `wrangler` steps work.

Once deployed, open `https://no-escape.<your-subdomain>.workers.dev/`, create your Blocklists, click **Devices → Add Device** to enroll Android (Device Owner), download `.mobileconfig` profiles, or grab Windows `.ps1` scripts, and start your first Session. Follow [no-escape.pages.dev](https://no-escape.pages.dev) or [deploy/ENROLLMENT_GUIDE.md](deploy/ENROLLMENT_GUIDE.md) for the step-by-step device enrollment guide.

## Before You Start — What You’re Getting Yourself Into

Read this honestly before enrolling your devices:

1. **You are acting as your own Enterprise IT Admin (MDM).** Instead of an App Store app that relies on Screen Time (which iOS lets you toggle off in 5 seconds), No Escape installs Apple **Mobile Device Management (MDM)** + **Android Enterprise Device Owner (DPC)** + system-level **Encrypted DNS (DoH)** + macOS **North Pole Security Santa** (SIP-protected kernel app blocking).
2. **Start in Stage 1 (already far stronger than Opal / Freedom / Cold Turkey):**
   - **Blocklists** are reusable collections of websites, browser URL paths (`youtube.com/shorts*`), iOS apps, Android package IDs, and Mac desktop apps. You can freely edit any blocklist whenever no active locked session is enforcing it.
   - **Sessions** (instant, recurring schedule, or permanent 24/7) pick which blocklists to enforce. Once a **Locked** session is active, trying to stop it early or remove targets from its blocklists returns HTTP `423 Locked` until it finishes — adding new targets still works immediately.
   - In Stage 1, you still control your Cloudflare account and Mac admin password for emergencies.
3. **Only enter Stage 2 (Zero-Backdoor Lockout) once you trust your setup:**
   - Locking yourself out completely means running No Escape on a **separate dedicated free Cloudflare account** (never your personal dev account), enabling `append_only_mode`, and timelocking your admin recovery credentials using [`drand` Quicknet](https://drand.love/) (`dee` / `tle`).
   - **Any custom duration or exact release date/time:** `30d` (1 month) is only an example duration — `drand` Quicknet supports any duration (`24h`, `7d`, `30d`, `90d`, `1y`, etc.) or exact target date/time down to 3-second precision.
   - **What you timelock on Cloudflare Workers:** There is no VM or SSH on the default Cloudflare Workers stack. You timelock your **dedicated No Escape Cloudflare account password + 2FA recovery codes**, **Mac admin password**, and **Apple Configurator supervision `.p12`**. *(For the optional legacy Linux VM stack, [`scripts/lock-root-key.sh`](scripts/lock-root-key.sh) generates and timelocks the VM’s Ed25519 SSH key.)*
   - Once timelocked, **literally nobody — not even you — can decrypt those keys until the target date arrives**. Test Stage 1 for at least a week first.
4. **Cloudflare Free Plan DNS Cap (Important):**
   - Cloudflare Workers Free allows **100,000 requests/day**. Control-plane traffic (MDM, APNs, Santa, dashboard) uses <3,000/day, **but** routing heavy raw DoH DNS from 3–4 devices directly through a Worker can cross 100k/day and hit `Error 1027` until midnight UTC.
   - **Recommended $0 fix:** Point your devices’ DoH URL to **Cloudflare Zero Trust Gateway Free** (unlimited DNS queries/day + built-in 500k+ Adult filter) in Settings, and let the Worker sync active blocked domains to Gateway automatically every minute via API.
5. **Honest Security Boundaries:**
   - **Personal iPhone/iPad (no Apple Business Manager):** Supervised Mode via free Apple Configurator removes all in-OS off-switches (no VPN creation, no clock change, no Settings erase, no disabling DoH). The physical ceiling without an LLC/ABM account is a ~45-minute USB DFU factory wipe.
   - **Native iOS YouTube/Instagram apps:** iOS sandboxing + TLS certificate pinning make blocking *only* Shorts or *only* Reels inside the official native apps impossible. Either block the native apps during focus sessions, or hide them and browse in iOS Safari with an MDM-forced Safari Web Extension.
   - **Android Device Owner (DPC) setup:** Full OS-level enforcement on Android uses **Android Enterprise Device Owner** (`com.noescape.dpc`), hiding blocked apps natively (`setApplicationHidden`), locking Private DNS, VPN, clock, safe boot, factory reset, and DPC uninstall. Zero-wipe setup via `adb shell dpm set-device-owner` requires temporarily removing Google/work accounts once (then signing right back in), or you can use 6-tap QR provisioning on a factory-reset phone — with **Private DNS / DoH** always available as a lightweight fallback.
   - **Developer laptops & AI agents:** On a machine where you can compile code, SSH to unrestricted cloud VMs, or prompt a coding agent with shell access, software-only friction can be subverted unless your network boundary (VM DNS/firewall + non-removable kernel network filter) also enforces the policy.

## Architecture (100% Cloudflare, Zero VM)

```text
  iPhone / iPad (MDM)     Android (Device Owner DPC)    macOS (SIP + Santa)    Windows (HKLM + Firewall)
          │                           │                          │                         │
          ├───── Encrypted DoH/DoT ───┼──────────────────────────┼──── Encrypted DoH ──────┤──▶ Cloudflare Gateway Free
          ├───── Apple MDM + APNs ────┼──────────────────────────┤                         │       ▲ (1-min Cron sync)
          │                           ├── /api/android/* ────────┤── North Pole Santa ─────┤       │
          │                           │   (60s Policy + Checkin) └── Forced Local ML CRX3 ─┘       │
          ▼                           ▼                                                            │
  Cloudflare Worker (worker/src/index.ts, *.workers.dev, $0) ──────────────────────────────────────┘
   ├─ D1 SQLite           Unified Sessions, Editable Blocklists, Enrolled Devices, MDM Queue
   ├─ /api/android/*      Device Owner policy, check-in, 6-tap QR JSON & zero-wipe ADB setup script
   ├─ R2 Bucket           Self-hosted signed CRX3 on-device ML NSFW vision shield
   ├─ mTLS Binding        Native HTTP/2 mTLS APNs wakes directly to api.push.apple.com
   ├─ WebCrypto CMS       Verifies Apple Mdm-Signature headers & generates device .p12 in-Worker
   ├─ /dns-query/:device  Optional built-in RFC 8484 DoH with 30s TTL clamping
   └─ /                   Calm dark-mode control plane (Sessions, Blocklists, Devices, Settings)
```

*(The original single-binary Rust server in `src/` remains available if you prefer self-hosting on a Linux VM. The public static setup guide in `site/` is published at [no-escape.pages.dev](https://no-escape.pages.dev).)*

## Why Traditional Focus Apps Fail vs. No Escape

| Category | Why Traditional Apps Fail | How No Escape Hardens It |
|---|---|---|
| **iOS App Store blockers** *(Opal, Freedom iOS, One Sec)* | Rely on Screen Time or a user VPN — toggle off in Settings or delete the app in 5 seconds. | **Supervised Mode + Apple MDM + `com.apple.dnsSettings.managed` (`ProhibitDisablement=true`) + `blockedAppBundleIDs`** — removes the off-switch, hides apps natively, blocks VPN creation, locks clock, disables Settings erase. |
| **Android Play Store blockers** *(AppBlock, StayFocused, Digital Wellbeing)* | Rely on Accessibility Services or a local VPN — force-stop, revoke Accessibility, or uninstall in seconds. | **Android Enterprise Device Owner (DPC)** via zero-wipe ADB (`dpm set-device-owner`) or 6-tap QR provisioning — hides apps natively (`setApplicationHidden`), locks Private DNS, VPN, clock, safe boot, factory reset, and blocks DPC uninstall. |
| **Browser extensions** *(LeechBlock, StayFocusd)* | Open Incognito, remove extension, or switch browsers. | **OS-level DoH DNS** catches every app/browser, plus **MDM Browser Policies** force-install the local ML extension (`ExtensionInstallForcelist`), disable Incognito, and disable browser-internal DoH. |
| **Mac blockers** *(Freedom Mac, SelfControl)* | Force-quit app, kill daemon, or edit `/etc/hosts`. | **North Pole Security Santa** runs on Apple EndpointSecurity as a **SIP-protected Non-Removable System Extension**. |
| **SaaS blockers** *(Freedom, Cold Turkey)* | $40–$100/yr subscriptions, Cold Turkey skips iOS, or you log into your cloud panel to undo blocks. | **100% $0 self-hosted Cloudflare stack** with locked sessions and optional **`drand` timelocked** admin credentials. |

## Documentation

- **[no-escape.pages.dev](https://no-escape.pages.dev)** — Interactive setup & device enrollment guide.
- **[worker/README.md](worker/README.md)** — Cloudflare Workers deployment reference (1-click deploy, `./scripts/setup.sh`, auto-schema bootstrap, `--add-mdm`, Cloudflare Gateway, optional CRX3, and manual `wrangler` steps).
- **[deploy/ENROLLMENT_GUIDE.md](deploy/ENROLLMENT_GUIDE.md)** — Full device enrollment walkthrough for macOS (zero wipe), Supervised iPhone & iPad (Apple Configurator), Android Device Owner (zero-wipe ADB & 6-tap QR + Private DNS fallback), Windows (zero wipe), optional CRX3, and Stage 2 `drand` timelock.

## License

MIT — see [LICENSE](LICENSE).
