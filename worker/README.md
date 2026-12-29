# No Escape — Cloudflare Workers Deployment Guide ($0, Zero VM)

This folder runs the entire No Escape server natively on your own **free Cloudflare account** using:
- **Cloudflare Workers** (API, Apple MDM, Santa sync, RFC 8484 DoH, calm dark-mode UI, 1-minute Cron reconciler)
- **Cloudflare D1** (SQLite database for unified Sessions, editable Blocklists, enrolled Devices, and MDM command queue)
- **Cloudflare R2** (serves the optional 4MB self-hosted local ML NSFW browser extension `.crx`)
- **Cloudflare mTLS Certificates** (optional for Path 1; required for Path 2 native HTTP/2 mTLS wakes directly to Apple `api.push.apple.com`)
- **Cloudflare Zero Trust Gateway Free** *(recommended for DNS)* — unlimited DNS queries/day + built-in adult category filter so heavy DNS traffic never hits Workers Free's 100k requests/day cap.

> **Interactive visual walkthrough:** [no-escape.pages.dev](https://no-escape.pages.dev)

---

## Fast Setup: 1-Click Browser Deploy or 1-Command Wizard

> **Dedicated Cloudflare account recommendation:** If you plan to use Stage 2 `drand` timelock later, deploy to a **separate dedicated free Cloudflare account** solely for No Escape so your other Cloudflare sites and Workers stay accessible while locked.

### Option A — 1-Click Deploy to Cloudflare (Path 1: 2-Minute Quick Start, Zero Apple Certs)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker)

Clicking the button deploys straight from [`worker/wrangler.toml`](wrangler.toml) into your own Cloudflare account:
- Automatically provisions D1 (`DB`) and R2 (`ASSETS`) and prompts you to set `ADMIN_TOKEN`.
- **Auto-bootstraps the D1 schema** via `ensureSchema(env.DB)` in `src/db.ts` on the first HTTP request or Cron trigger — no manual `wrangler d1 execute` command needed.
- **Runs in DNS-only Quick Start mode** with zero Apple certificates: Encrypted DoH DNS (`/dns-query/<device>`), Cloudflare Gateway sync, macOS Santa sync (`/santa/*`), and Windows lockdown (`HKLM` + Firewall) work immediately. Apple MDM enrollment endpoints stay cleanly gated (returning `APPLE_MDM_NOT_CONFIGURED`) and `GET /api/status` reports readiness via `setup_status` until you add Apple MDM.

### Option B — 1-Command Setup Wizard (`./scripts/setup.sh` / `npm run setup`)

From the repository root (or inside `worker/` via `npm run setup -- <flags>`), the interactive setup wizard handles D1, R2, `worker/wrangler.jsonc`, schema initialization, deployment, secrets, and a live `/api/status` health check:

```bash
# From repo root:
./scripts/setup.sh               # Interactive menu (Quick Start, Full MDM, or Add MDM)
./scripts/setup.sh --quick       # Path 1: 2-minute Quick Start, zero Apple certs (alias: --dns-only)
./scripts/setup.sh --full        # Path 2: Full Bulletproof (adds private MDM CA + Apple Push Cert mTLS)
./scripts/setup.sh --add-mdm     # Upgrade an existing 1-click deploy or Quick Start Worker to Apple MDM
./scripts/setup.sh --dry-run     # Preview every step without modifying Cloudflare or disk
./scripts/setup.sh --help        # Show full CLI usage

# Equivalent from inside worker/:
npm run setup -- --quick
npm run setup -- --full
npm run setup -- --add-mdm
```

### How `wrangler.toml`, `wrangler.jsonc`, and `--add-mdm` Work Together

- **`worker/wrangler.toml` (committed):** Public default configuration for 1-click browser deploys (Quick Start mode: D1 `DB`, R2 `ASSETS`, 1-minute Cron, no Apple mTLS bindings).
- **`worker/wrangler.jsonc` (local, gitignored):** Created and updated by `./scripts/setup.sh` (or manual setup). Wrangler automatically prefers `wrangler.jsonc` over `wrangler.toml`, keeping your private D1 `database_id`, APNs mTLS `certificate_id`, and `APNS_TOPIC` out of Git.
- **Upgrading after 1-click deploy (`--add-mdm`):** Started in the browser or with `--quick` and ready for Supervised iPhone/iPad or SIP-locked Mac MDM? Run `./scripts/setup.sh --add-mdm`. It reuses your existing D1 database, R2 bucket, and `ADMIN_TOKEN` without clobbering existing IDs, generates your private MDM CA (`pki/ca.crt` + `pki/ca.key`), walks through the free Apple Push Certificate flow (`mdmcert.download` + `identity.apple.com/pushcert`), uploads the mTLS certificate + CA secrets, merges the bindings into `worker/wrangler.jsonc`, and redeploys.

> **Back up your PKI offline:** Cloudflare Worker secrets (`MDM_CA_CERT`, `MDM_CA_KEY`) and mTLS bindings are write-only and cannot be downloaded back. Keep an encrypted offline backup of `pki/ca.crt`, `pki/ca.key`, `apns.pem`, and `apns.key`; losing `ca.key` requires re-enrolling Apple devices.

---

## Recommended: Connect Cloudflare Zero Trust Gateway Free (Unlimited DNS)

Cloudflare Workers Free allows 100,000 requests/day. Control-plane traffic uses <3,000/day, but routing heavy raw DoH DNS from 3+ devices directly through a Worker can cross 100k/day and hit `Error 1027` until midnight UTC.

1. In Cloudflare Dashboard → **Zero Trust** → **Gateway** → **DNS Locations**, create a location to get your personal DoH URL (`https://<id>.cloudflare-gateway.com/dns-query`).
2. Create a Gateway Hostname List (`no-escape-active`) and a DNS block policy referencing that list (plus optionally enable the built-in **Adult Themes** category).
3. Paste your Gateway DoH URL into No Escape **Settings**, and optionally bind `CF_GATEWAY_ACCOUNT_ID`, `CF_GATEWAY_API_TOKEN`, and `CF_GATEWAY_LIST_ID` via `./scripts/setup.sh` or `wrangler secret put` so the 1-minute Cron keeps your Gateway list synced automatically.

---

## Optional: Self-Hosted Local ML NSFW Browser Shield (CRX3)

> **Skip this unless you want forced Chrome/Brave/Edge on-device vision filtering.** No Escape works completely without it (and Cloudflare Zero Trust Gateway Free + Safari/iOS built-in adult filters require no extension build).

The signed `.crx` is not committed in Git because each self-hosted deployment signs with its own RSA key and Worker hostname. To build and host it on R2:

```bash
# 1. Pack & sign extension/ locally with your Worker hostname (prints your 32-char EXT_ID)
mkdir -p ../pki ../ext
python3 ../scripts/pack-crx3.py ../extension ../pki/ext.key ../ext/no-escape-shield.crx \
  --host no-escape.<your-subdomain>.workers.dev

# 2. Upload the signed CRX3 to your R2 bucket
npx wrangler r2 object put no-escape-assets/no-escape-shield.crx \
  --file ../ext/no-escape-shield.crx \
  --content-type application/x-chrome-extension \
  --remote
```

Then save the printed 32-character `EXT_ID` via `PUT /api/settings` (`{"browser_extension_id": "<EXT_ID>", "adult_shield_enabled": true}` with header `X-No-Escape-Token: <ADMIN_TOKEN>`), or enable **Adult Content Shield** in **Settings**.

---

## Manual Setup (Advanced)

Use these commands if you prefer to run every `wrangler` and `openssl` step by hand instead of using the 1-click button or `./scripts/setup.sh`.

### 1. Prerequisites

1. A **free Cloudflare account** (use a separate dedicated account if you plan to use Stage 2 `drand` timelock later).
2. Node.js 20+ and `npx wrangler login`.
3. *(Path 2 Apple MDM only)* A free **Apple MDM Push Certificate** (`apns.pem` + `apns.key`) signed via [mdmcert.download](https://mdmcert.download) + [Apple Push Certificates Portal](https://identity.apple.com/pushcert/) (requires any free Apple ID; renews once per year).
4. *(Path 2 Apple MDM only)* A self-signed private MDM CA (`ca.crt` + `ca.key`) generated locally with OpenSSL:
   ```bash
   mkdir -p ../pki
   openssl genrsa -out ../pki/ca.key 2048
   chmod 600 ../pki/ca.key
   openssl req -x509 -new -nodes -key ../pki/ca.key -sha256 -days 3650 \
     -subj "/CN=No Escape MDM CA" -out ../pki/ca.crt
   ```

### 2. Provision Cloudflare Resources ($0)

```bash
cd worker
npm install

npx wrangler d1 create no-escape
npx wrangler r2 bucket create no-escape-assets

# Path 2 Apple MDM only:
npx wrangler mtls-certificate upload \
  --cert ../pki/apns.pem \
  --key ../pki/apns.key \
  --name no-escape-apns
```

Extract your APNs topic (`com.apple.mgmt.External.<uuid>`):
```bash
openssl x509 -in ../pki/apns.pem -noout -subject
```

Copy `wrangler.example.jsonc` to `wrangler.jsonc` (gitignored so your IDs stay private and preferred over `wrangler.toml` by Wrangler) and fill in:
- `database_id`
- `certificate_id` *(omit `mtls_certificates` and `APNS_TOPIC` if running DNS-only Quick Start)*
- `APNS_TOPIC`

### 3. Initialize Database, Upload Secrets & Deploy

```bash
# Optional — the Worker also auto-bootstraps tables via ensureSchema(env.DB) on first request:
npx wrangler d1 execute no-escape --remote --file=schema.sql

# Required admin token for dashboard/API changes:
npx wrangler secret put ADMIN_TOKEN

# Path 2 Apple MDM only:
npx wrangler secret put MDM_CA_CERT < ../pki/ca.crt
npx wrangler secret put MDM_CA_KEY  < ../pki/ca.key

npx wrangler deploy
```

For local development with `npm run dev`, copy `.dev.vars.example` to `.dev.vars` (gitignored) and set `ADMIN_TOKEN`.

---

## Enroll Your Devices

Follow [deploy/ENROLLMENT_GUIDE.md](../deploy/ENROLLMENT_GUIDE.md) or [no-escape.pages.dev](https://no-escape.pages.dev) for step-by-step macOS (zero wipe), Supervised iPhone/iPad, Windows, Android Private DNS, and optional Stage 2 `drand` timelock hardening.

## Run Tests Locally

```bash
npm run typecheck
npm test
```
