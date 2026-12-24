# Focus Fortress ($0 Self-Hosted on Cloudflare)

An open-source, OS-level focus blocker across **iPhone, iPad, macOS, and Windows** that runs **100% on your own free Cloudflare account** — **no VPS, no Oracle VM, no Linux server, and no $40–$100/yr subscription**.

> **Self-hosted only:** Nobody hosts Focus Fortress for you. Each user deploys their own private copy to their own free Cloudflare account (`*.workers.dev` + D1 + R2 + mTLS APNs) in ~5 minutes, so your DNS queries, device tokens, and schedules never touch anyone else’s server.

## Before You Start — What You’re Getting Yourself Into

Read this honestly before enrolling your devices:

1. **You are acting as your own Enterprise IT Admin (MDM).** Instead of an App Store app that relies on Screen Time (which iOS lets you toggle off in 5 seconds), Focus Fortress installs Apple **Mobile Device Management (MDM)** + system-level **Encrypted DNS (DoH)** + macOS **North Pole Security Santa** (SIP-protected kernel app blocking).
2. **Start in Stage 1 (already far stronger than Opal / Freedom / Cold Turkey):**
   - **Blocklists** are reusable collections of websites, browser URL paths (`youtube.com/shorts*`), iOS apps, and Mac desktop apps. You can freely edit any blocklist whenever no active locked session is enforcing it.
   - **Sessions** (instant, recurring schedule, or permanent 24/7) pick which blocklists to enforce. Once a **Locked** session is active, you cannot stop it early or remove targets from its blocklists until it finishes — adding new targets still works immediately.
   - In Stage 1, you still control your Cloudflare account and Mac admin password for emergencies.
3. **Only enter Stage 2 (Zero-Backdoor Lockout) once you trust your setup:**
   - Locking yourself out completely means putting Focus Fortress on a **separate dedicated free Cloudflare account** (never your personal dev account!), enabling `append_only_mode`, and timelocking your Cloudflare recovery codes / Mac admin password / Apple Configurator supervision `.p12` using [`drand` Quicknet timelock encryption](scripts/lock-root-key.sh).
   - Once timelocked, **literally nobody — not even you — can decrypt those keys until the target date arrives**. Test Stage 1 for at least a week first.
4. **Cloudflare Free Plan DNS Cap (Important):**
   - Cloudflare Workers Free allows **100,000 requests/day**. Control-plane traffic (MDM, APNs, Santa, dashboard) uses <3,000/day, **but** routing heavy raw DoH DNS from 3–4 devices directly through a Worker can cross 100k/day and hit `Error 1027` until midnight UTC.
   - **Recommended $0 fix:** Point your devices’ DoH URL to **Cloudflare Zero Trust Gateway Free** (unlimited DNS queries/day + built-in 500k+ Adult filter) in Settings, and let the Worker sync active blocked domains to Gateway automatically every minute via API.
5. **Honest Security Boundaries:**
   - **Personal iPhone/iPad (no Apple Business Manager):** Supervised Mode via free Apple Configurator removes all in-OS off-switches (no VPN creation, no clock change, no Settings erase, no disabling DoH). The physical ceiling without an LLC/ABM account is a ~45-minute USB DFU factory wipe.
   - **Native iOS YouTube/Instagram apps:** iOS sandboxing + TLS certificate pinning make blocking *only* Shorts or *only* Reels inside the official native apps impossible. Either block the native apps during focus sessions, or hide them and browse in iOS Safari with an MDM-forced Safari Web Extension.
   - **Developer laptops & AI agents:** On a machine where you can compile code, SSH to unrestricted cloud VMs, or prompt a coding agent with shell access, software-only friction can be subverted unless your network boundary (VM DNS/firewall + non-removable kernel network filter) also enforces the policy.

## Architecture (100% Cloudflare, Zero VM)

```text
  iPhone / iPad (Supervised)       macOS (SIP + Santa)         Windows (HKLM Policy + Firewall)
             │                              │                                │
             ├──── Encrypted DoH DNS ───────┼─────────── Encrypted DoH ──────┤──▶ Cloudflare Gateway Free (Unlimited DNS)
             ├──── Apple MDM + APNs ────────┤                                │          ▲ (1-min Cron API sync)
             │                              ├── North Pole Santa Sync ───────┤          │
             │                              └── Forced Local ML CRX3 ────────┘          │
             ▼                                                                          │
  Cloudflare Worker (worker/src/index.ts, *.workers.dev, $0) ───────────────────────────┘
   ├─ D1 SQLite           Unified Sessions, Editable Blocklists, Enrolled Devices, MDM Queue
   ├─ R2 Bucket           Self-hosted signed CRX3 on-device ML NSFW vision shield
   ├─ mTLS Binding        Native HTTP/2 mTLS APNs wakes directly to api.push.apple.com
   ├─ WebCrypto CMS       Verifies Apple Mdm-Signature headers & generates device .p12 in-Worker
   ├─ /dns-query/:device  Optional built-in RFC 8484 DoH with 30s TTL clamping
   └─ /                   Calm dark-mode control plane (Sessions, Blocklists, Devices, Settings)
```

*(The original single-binary Rust server in `src/` remains available if you prefer self-hosting on a Linux VM.)*

## Why Traditional Focus Apps Fail vs. Focus Fortress

| Category | Why Traditional Apps Fail | How Focus Fortress Hardens It |
|---|---|---|
| **iOS App Store blockers** *(Opal, Freedom iOS, One Sec)* | Rely on Screen Time or a user VPN — toggle off in Settings or delete the app in 5 seconds. | **Supervised Mode + Apple MDM + `com.apple.dnsSettings.managed` (`ProhibitDisablement=true`) + `blockedAppBundleIDs`** — removes the off-switch, hides apps natively, blocks VPN creation, locks clock, disables Settings erase. |
| **Browser extensions** *(LeechBlock, StayFocusd)* | Open Incognito, remove extension, or switch browsers. | **OS-level DoH DNS** catches every app/browser, plus **MDM Browser Policies** force-install the local ML extension (`ExtensionInstallForcelist`), disable Incognito, and disable browser-internal DoH. |
| **Mac blockers** *(Freedom Mac, SelfControl)* | Force-quit app, kill daemon, or edit `/etc/hosts`. | **North Pole Security Santa** runs on Apple EndpointSecurity as a **SIP-protected Non-Removable System Extension**. |
| **SaaS blockers** *(Freedom, Cold Turkey)* | $40–$100/yr subscriptions, Cold Turkey skips iOS, or you log into your cloud panel to undo blocks. | **100% $0 self-hosted Cloudflare stack** with locked sessions and optional **`drand` timelocked** admin credentials. |

## Quick Start (Cloudflare Workers — 5 Minutes, $0)

See [worker/README.md](worker/README.md) for the full step-by-step Cloudflare deployment guide:

```bash
cd worker
npm install

# 1. Create your own free Cloudflare D1 database & R2 bucket
npx wrangler d1 create focus-fortress
npx wrangler r2 bucket create focus-fortress-assets

# 2. Get a free Apple MDM Push Certificate via mdmcert.download + identity.apple.com/pushcert
#    then upload it as a Cloudflare mTLS client certificate:
npx wrangler mtls-certificate upload --cert apns.pem --key apns.key --name focus-fortress-apns

# 3. Copy wrangler.example.jsonc -> wrangler.jsonc (gitignored) and paste your IDs & APNS_TOPIC
cp wrangler.example.jsonc wrangler.jsonc

# 4. Initialize D1 schema, upload your private MDM CA & admin token secrets, and deploy!
npx wrangler d1 execute focus-fortress --remote --file=schema.sql
npx wrangler secret put MDM_CA_CERT < ca.crt
npx wrangler secret put MDM_CA_KEY  < ca.key
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

Then open `https://focus-fortress.<your-subdomain>.workers.dev/`, create your Blocklists, click **Devices → Add Device** to download `.mobileconfig` / Windows `.ps1` profiles, and start your first Session. See [deploy/ENROLLMENT_GUIDE.md](deploy/ENROLLMENT_GUIDE.md) for the full macOS (zero wipe), Supervised iPhone/iPad, Windows, optional local ML CRX3, and Stage 2 `drand` timelock walkthrough.

## License

MIT — see [LICENSE](LICENSE).
