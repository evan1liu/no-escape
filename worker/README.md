# Focus Fortress — Cloudflare Workers Deployment Guide ($0, Zero VM)

This folder runs the entire Focus Fortress server natively on your own **free Cloudflare account** using:
- **Cloudflare Workers** (API, Apple MDM, Santa sync, RFC 8484 DoH, calm dark-mode UI, 1-minute Cron reconciler)
- **Cloudflare D1** (SQLite database for unified Sessions, editable Blocklists, enrolled Devices, and MDM command queue)
- **Cloudflare R2** (serves the optional 4MB self-hosted local ML NSFW browser extension `.crx`)
- **Cloudflare mTLS Certificates** (native HTTP/2 mTLS wakes directly to Apple `api.push.apple.com`)
- **Cloudflare Zero Trust Gateway Free** *(recommended for DNS)* — unlimited DNS queries/day + built-in adult category filter so heavy DNS traffic never hits Workers Free's 100k requests/day cap.

## 1. Prerequisites

1. A **free Cloudflare account** (if you plan to use Stage 2 timelock later, create a **separate dedicated Cloudflare account** solely for Focus Fortress so you never lock yourself out of your other projects).
2. Node.js 20+ and `npx wrangler login`.
3. A free **Apple MDM Push Certificate** (`apns.pem` + `apns.key`) signed via [mdmcert.download](https://mdmcert.download) + [Apple Push Certificates Portal](https://identity.apple.com/pushcert/) (requires any free Apple ID; renews once per year).
4. A self-signed private MDM CA (`ca.crt` + `ca.key`) generated locally with OpenSSL:
   ```bash
   openssl genrsa -out ca.key 2048
   openssl req -x509 -new -nodes -key ca.key -sha256 -days 3650 \
     -subj "/CN=Focus Fortress Private MDM CA" -out ca.crt
   ```

## 2. Provision Cloudflare Resources ($0)

```bash
cd worker
npm install

npx wrangler d1 create focus-fortress
npx wrangler r2 bucket create focus-fortress-assets
npx wrangler mtls-certificate upload \
  --cert ../pki/apns.pem \
  --key ../pki/apns.key \
  --name focus-fortress-apns
```

Extract your APNs topic (`com.apple.mgmt.External.<uuid>`):
```bash
openssl x509 -in ../pki/apns.pem -noout -subject
```

Copy `wrangler.example.jsonc` to `wrangler.jsonc` (gitignored so your IDs stay private) and fill in:
- `database_id`
- `certificate_id`
- `APNS_TOPIC`

## 3. Initialize Database, Upload Secrets & Deploy

```bash
npx wrangler d1 execute focus-fortress --remote --file=schema.sql
npx wrangler secret put MDM_CA_CERT < ../pki/ca.crt
npx wrangler secret put MDM_CA_KEY  < ../pki/ca.key
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

### Optional: Self-Hosted Local ML NSFW Browser Shield (CRX3)

> **Skip this unless you want forced Chrome/Brave/Edge on-device vision filtering.** Focus Fortress works completely without it (and Cloudflare Zero Trust Gateway Free + Safari/iOS built-in adult filters require no extension build).

The signed `.crx` is not committed in Git because each self-hosted deployment signs with its own RSA key and Worker hostname. To build and host it on R2:

```bash
# 1. Pack & sign extension/ locally with your Worker hostname (prints your 32-char EXT_ID)
mkdir -p ../pki ../ext
python3 ../scripts/pack-crx3.py ../extension ../pki/ext.key ../ext/focus-fortress-shield.crx \
  --host focus-fortress.<your-subdomain>.workers.dev

# 2. Upload the signed CRX3 to your R2 bucket
npx wrangler r2 object put focus-fortress-assets/focus-fortress-shield.crx \
  --file ../ext/focus-fortress-shield.crx \
  --content-type application/x-chrome-extension \
  --remote
```

Then paste the printed 32-character `EXT_ID` into **Settings → Browser Extension ID** in your Focus Fortress dashboard and enable **Adult Content Shield**.

## 4. Recommended: Connect Cloudflare Zero Trust Gateway Free (Unlimited DNS)

1. In Cloudflare Dashboard → **Zero Trust** → **Gateway** → **DNS Locations**, create a location to get your personal DoH URL (`https://<id>.cloudflare-gateway.com/dns-query`).
2. Create a Gateway Hostname List (`focus-fortress-active`) and a DNS block policy referencing that list (plus optionally enable the built-in **Adult Themes** category).
3. Paste your Gateway DoH URL into Focus Fortress **Settings**, and optionally bind `CF_GATEWAY_ACCOUNT_ID`, `CF_GATEWAY_API_TOKEN`, and `CF_GATEWAY_LIST_ID` via `wrangler secret put` so the 1-minute Cron keeps your Gateway list synced automatically.

## 5. Enroll Your Devices

Follow [deploy/ENROLLMENT_GUIDE.md](../deploy/ENROLLMENT_GUIDE.md) for step-by-step macOS (zero wipe), Supervised iPhone/iPad, Windows, and optional Stage 2 `drand` timelock hardening.

## 6. Run Tests Locally

```bash
npm run typecheck
npm test
```
