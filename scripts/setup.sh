#!/usr/bin/env bash
# No Escape — 1-Command Interactive Cloudflare Workers Setup Wizard
# Compatible with macOS default Bash 3.2+ and Linux Bash.
# Setup / enroll / tighten-only (no uninstall or lock-bypass actions).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKER_DIR="$REPO_ROOT/worker"
PKI_DIR="$REPO_ROOT/pki"
WRANGLER_JSONC="$WORKER_DIR/wrangler.jsonc"

MODE=""
DRY_RUN=0
D1_NAME="no-escape"
R2_NAME="no-escape-assets"
MTLS_CERT_NAME="no-escape-apns"
WORKER_NAME="no-escape"

# Styling (disabled when stdout is not a TTY)
if [ -t 1 ]; then
  C_BOLD="$(printf '\033[1m')"
  C_DIM="$(printf '\033[2m')"
  C_BLUE="$(printf '\033[34m')"
  C_GREEN="$(printf '\033[32m')"
  C_RED="$(printf '\033[31m')"
  C_RESET="$(printf '\033[0m')"
else
  C_BOLD=""
  C_DIM=""
  C_BLUE=""
  C_GREEN=""
  C_RED=""
  C_RESET=""
fi

info()  { printf "%s==>%s %s\n" "$C_BLUE" "$C_RESET" "$*"; }
ok()    { printf "%s[ok]%s %s\n" "$C_GREEN" "$C_RESET" "$*"; }
note()  { printf "%s    %s%s\n" "$C_DIM" "$*" "$C_RESET"; }
err()   { printf "%s[error]%s %s\n" "$C_RED" "$C_RESET" "$*" >&2; }

print_help() {
  cat <<'EOF'
No Escape — 1-Command Cloudflare Setup Wizard ($0, Zero VM)
Docs: https://no-escape.pages.dev | https://github.com/evan1liu/no-escape

Usage:
  ./scripts/setup.sh [OPTIONS]
  npm --prefix worker run setup -- [OPTIONS]

Modes (choose one, or omit for an interactive menu):
  --quick, --dns-only   Path 1: Quick Start (2 min) — Encrypted DNS (DoH) +
                        Cloudflare Gateway + Android Device Owner (DPC) + Santa (Mac) + Windows lockdown.
                        No Apple Push Certificate needed.
  --full                Path 2: Full Bulletproof — Everything in Quick Start
                        plus private MDM CA + Apple Push Certificate (APNs)
                        for iPhone, iPad, and Mac MDM enrollment.
  --add-mdm             Upgrade an existing 1-click "Deploy to Cloudflare" or
                        Quick Start install by adding private MDM CA + APNs
                        mTLS certificate without clobbering existing IDs.

Options:
  --dry-run             Print every step without modifying Cloudflare,
                        worker/wrangler.jsonc, or pki/.
  -h, --help            Show this help message and exit.

Examples:
  ./scripts/setup.sh
  ./scripts/setup.sh --quick
  ./scripts/setup.sh --full
  ./scripts/setup.sh --add-mdm
  ./scripts/setup.sh --quick --dry-run
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --quick|--dns-only)
      MODE="quick"
      shift
      ;;
    --full)
      MODE="full"
      shift
      ;;
    --add-mdm)
      MODE="add-mdm"
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      print_help
      exit 0
      ;;
    *)
      err "Unknown option: $1"
      printf "Run './scripts/setup.sh --help' for usage.\n" >&2
      exit 1
      ;;
  esac
done

expand_tilde() {
  case "$1" in
    "~"|"~/"*)
      printf "%s%s" "$HOME" "${1#\~}"
      ;;
    *)
      printf "%s" "$1"
      ;;
  esac
}

run_wrangler() {
  if command -v wrangler >/dev/null 2>&1; then
    (cd "$WORKER_DIR" && wrangler "$@")
  else
    (cd "$WORKER_DIR" && npx --yes wrangler "$@")
  fi
}

# Read a field from existing worker/wrangler.jsonc using node (safe JSONC comment stripping)
read_existing_config_field() {
  local field="$1"
  if [ ! -f "$WRANGLER_JSONC" ]; then
    return 0
  fi
  node - "$WRANGLER_JSONC" "$field" <<'NODE'
const fs = require('fs');
const [file, field] = process.argv.slice(2);
function stripJsonc(src) {
  let out = '';
  let inStr = false;
  let esc = false;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (inStr) {
      out += c;
      if (esc) { esc = false; }
      else if (c === '\\') { esc = true; }
      else if (c === '"') { inStr = false; }
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}
try {
  const cfg = JSON.parse(stripJsonc(fs.readFileSync(file, 'utf8')));
  let val = '';
  if (field === 'name') val = cfg.name || '';
  else if (field === 'database_id') val = (cfg.d1_databases && cfg.d1_databases[0] && cfg.d1_databases[0].database_id) || '';
  else if (field === 'database_name') val = (cfg.d1_databases && cfg.d1_databases[0] && cfg.d1_databases[0].database_name) || '';
  else if (field === 'bucket_name') val = (cfg.r2_buckets && cfg.r2_buckets[0] && cfg.r2_buckets[0].bucket_name) || '';
  else if (field === 'certificate_id') val = (cfg.mtls_certificates && cfg.mtls_certificates[0] && cfg.mtls_certificates[0].certificate_id) || '';
  else if (field === 'apns_topic') val = (cfg.vars && cfg.vars.APNS_TOPIC) || '';
  if (val) process.stdout.write(String(val));
} catch (_) {
  // Ignore malformed existing file
}
NODE
}

is_placeholder_id() {
  case "$1" in
    ""|"REPLACE_WITH"*|"00000000-0000-0000-0000-000000000000")
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

write_wrangler_jsonc() {
  local worker_name="$1"
  local db_name="$2"
  local db_id="$3"
  local has_r2="$4"
  local r2_name="$5"
  local cert_id="$6"
  local apns_topic="$7"

  if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] Would write/merge $WRANGLER_JSONC"
    note "worker=$worker_name d1=$db_name($db_id) r2=$([ "$has_r2" -eq 1 ] && printf '%s' "$r2_name" || printf 'skipped') mtls=$([ -n "$cert_id" ] && printf '%s' "$cert_id" || printf 'none')"
    return 0
  fi

  node - "$WRANGLER_JSONC" "$worker_name" "$db_name" "$db_id" "$has_r2" "$r2_name" "$cert_id" "$apns_topic" <<'NODE'
const fs = require('fs');
const [file, workerName, dbName, dbId, hasR2, r2Name, certId, apnsTopic] = process.argv.slice(2);

function stripJsonc(src) {
  let out = '';
  let inStr = false;
  let esc = false;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (inStr) {
      out += c;
      if (esc) { esc = false; }
      else if (c === '\\') { esc = true; }
      else if (c === '"') { inStr = false; }
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

let cfg = {};
if (fs.existsSync(file)) {
  try {
    cfg = JSON.parse(stripJsonc(fs.readFileSync(file, 'utf8')));
  } catch (_) {
    cfg = {};
  }
}

cfg.$schema = cfg.$schema || 'node_modules/wrangler/config-schema.json';
cfg.name = cfg.name || workerName || 'no-escape';
cfg.main = cfg.main || 'src/index.ts';
cfg.compatibility_date = cfg.compatibility_date || '2026-01-01';
cfg.compatibility_flags = Array.isArray(cfg.compatibility_flags) && cfg.compatibility_flags.length
  ? cfg.compatibility_flags
  : ['nodejs_compat'];
cfg.triggers = cfg.triggers && Array.isArray(cfg.triggers.crons) && cfg.triggers.crons.length
  ? cfg.triggers
  : { crons: ['* * * * *'] };

if (dbId) {
  const existingDbs = Array.isArray(cfg.d1_databases) ? cfg.d1_databases : [];
  const idx = existingDbs.findIndex((d) => d && d.binding === 'DB');
  const existingName = idx >= 0 && existingDbs[idx].database_name ? existingDbs[idx].database_name : '';
  const existingId = idx >= 0 && existingDbs[idx].database_id ? existingDbs[idx].database_id : '';
  const isPlaceholder = (id) => !id || id.startsWith('REPLACE_WITH') || id === '00000000-0000-0000-0000-000000000000';
  const entry = {
    binding: 'DB',
    database_name: existingName || dbName || 'no-escape',
    database_id: !isPlaceholder(existingId) ? existingId : dbId,
  };
  if (idx >= 0) existingDbs[idx] = { ...existingDbs[idx], ...entry };
  else existingDbs.unshift(entry);
  cfg.d1_databases = existingDbs;
}

if (hasR2 === '1' && r2Name) {
  const existingR2 = Array.isArray(cfg.r2_buckets) ? cfg.r2_buckets : [];
  const idx = existingR2.findIndex((b) => b && b.binding === 'ASSETS');
  const entry = { binding: 'ASSETS', bucket_name: r2Name };
  if (idx >= 0) existingR2[idx] = { ...existingR2[idx], ...entry };
  else existingR2.unshift(entry);
  cfg.r2_buckets = existingR2;
}

if (certId) {
  const existingMtls = Array.isArray(cfg.mtls_certificates) ? cfg.mtls_certificates : [];
  const idx = existingMtls.findIndex((m) => m && m.binding === 'APNS_CERT');
  const entry = { binding: 'APNS_CERT', certificate_id: certId };
  if (idx >= 0) existingMtls[idx] = { ...existingMtls[idx], ...entry };
  else existingMtls.unshift(entry);
  cfg.mtls_certificates = existingMtls;
}

if (apnsTopic) {
  cfg.vars = (cfg.vars && typeof cfg.vars === 'object') ? cfg.vars : {};
  cfg.vars.APNS_TOPIC = apnsTopic;
}

const header = '// Generated by scripts/setup.sh (gitignored so your Cloudflare resource IDs stay private).\n';
fs.writeFileSync(file, header + JSON.stringify(cfg, null, 2) + '\n', 'utf8');
NODE
  ok "Updated $WRANGLER_JSONC (gitignored)"
}

extract_apns_topic() {
  local cert_path="$1"
  local subj
  subj="$(openssl x509 -in "$cert_path" -noout -subject 2>/dev/null || true)"
  node - "$subj" <<'NODE'
const s = process.argv[2] || '';
const m = s.match(/com\.apple\.mgmt\.[A-Za-z0-9._-]+/);
if (m) process.stdout.write(m[0]);
NODE
}

secret_exists() {
  local target_key="$1"
  local list_out
  list_out="$(run_wrangler secret list --format json 2>/dev/null || true)"
  if [ -z "$list_out" ]; then
    return 1
  fi
  node - "$list_out" "$target_key" <<'NODE'
const [raw, key] = process.argv.slice(2);
try {
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end < 0) process.exit(1);
  const arr = JSON.parse(raw.slice(start, end + 1));
  if (Array.isArray(arr) && arr.some((item) => item && item.name === key)) {
    process.exit(0);
  }
} catch (_) {}
process.exit(1);
NODE
}

put_secret_value() {
  local key="$1"
  local val="$2"
  if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] Would upload Cloudflare Worker secret: $key"
    return 0
  fi
  printf '%s' "$val" | run_wrangler secret put "$key" >/dev/null
  ok "Uploaded secret: $key"
}

put_secret_file() {
  local key="$1"
  local filepath="$2"
  if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] Would upload Cloudflare Worker secret $key from $filepath"
    return 0
  fi
  run_wrangler secret put "$key" < "$filepath" >/dev/null
  ok "Uploaded secret: $key"
}

# ==============================================================================
# Banner & Dedicated Cloudflare Account Callout
# ==============================================================================
printf "\n%sNo Escape — Cloudflare Workers Setup Wizard%s\n" "$C_BOLD" "$C_RESET"
if [ "$DRY_RUN" -eq 1 ]; then
  printf "%sMode: DRY RUN (no changes will be written to Cloudflare or disk)%s\n" "$C_BLUE" "$C_RESET"
fi
cat <<'EOF'

------------------------------------------------------------------------------
IMPORTANT: Dedicated Cloudflare Account Recommendation
If you plan to use Stage 2 drand timelock later, sign into a SEPARATE
dedicated free Cloudflare account solely for No Escape so your other
Cloudflare sites and Workers remain accessible while locked.
------------------------------------------------------------------------------

EOF

# Interactive mode menu if no mode flag provided
if [ -z "$MODE" ]; then
  if [ "$DRY_RUN" -eq 1 ]; then
    MODE="quick"
    note "Dry run without explicit path flag; defaulting to --quick (pass --full or --add-mdm to preview those paths)."
  elif [ ! -t 0 ]; then
    err "Non-interactive stdin detected. Pass --quick, --full, or --add-mdm."
    exit 1
  else
    printf "Choose your setup path:\n"
    printf "  1) Quick Start — 2 min (Encrypted DNS + Gateway + Android DPC + Santa + Windows)\n"
    printf "  2) Full Bulletproof (adds Apple MDM for iPhone, iPad, and Mac)\n"
    printf "  3) Add Apple MDM to an existing Quick Start or 1-click deploy\n\n"
    printf "Select [1-3] (default 1): "
    read -r CHOICE
    case "${CHOICE:-1}" in
      1) MODE="quick" ;;
      2) MODE="full" ;;
      3) MODE="add-mdm" ;;
      *)
        err "Invalid selection: $CHOICE"
        exit 1
        ;;
    esac
  fi
fi

info "Selected path: $MODE"

# ==============================================================================
# Step 1: Preflight checks
# ==============================================================================
info "Step 1/8: Checking prerequisites (Node.js >= 20, npm, openssl, curl, wrangler)"

for cmd in node npm openssl curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    err "Missing required command: $cmd"
    if [ "$cmd" = "node" ] || [ "$cmd" = "npm" ]; then
      printf "Install Node.js 20+ from https://nodejs.org or via 'brew install node'.\n" >&2
    fi
    exit 1
  fi
done

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  err "Node.js 20+ is required (found $(node -v)). Upgrade Node.js and re-run."
  exit 1
fi
ok "Node.js $(node -v), npm $(npm -v), openssl available"

if [ ! -d "$WORKER_DIR" ]; then
  err "Worker directory not found at $WORKER_DIR"
  exit 1
fi

if [ ! -d "$WORKER_DIR/node_modules" ]; then
  if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] Would run: npm install in $WORKER_DIR"
  else
    info "Installing worker dependencies..."
    (cd "$WORKER_DIR" && npm install)
    ok "Installed worker dependencies"
  fi
else
  ok "worker/node_modules present"
fi

if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would verify wrangler CLI and Cloudflare authentication (wrangler whoami / login)"
else
  WRANGLER_VER="$(run_wrangler --version 2>/dev/null | head -n 1 || true)"
  ok "Wrangler ready${WRANGLER_VER:+ ($WRANGLER_VER)}"
  if ! run_wrangler whoami >/dev/null 2>&1; then
    info "Not logged in to Cloudflare yet. Opening wrangler login..."
    run_wrangler login
  fi
  ok "Cloudflare account authenticated"
fi

# Read any existing local wrangler.jsonc fields so we never clobber IDs on re-runs or --add-mdm
EXISTING_WORKER_NAME="$(read_existing_config_field name)"
EXISTING_DB_NAME="$(read_existing_config_field database_name)"
EXISTING_DB_ID="$(read_existing_config_field database_id)"
EXISTING_R2_NAME="$(read_existing_config_field bucket_name)"
EXISTING_CERT_ID="$(read_existing_config_field certificate_id)"
EXISTING_APNS_TOPIC="$(read_existing_config_field apns_topic)"

if [ -n "$EXISTING_WORKER_NAME" ]; then WORKER_NAME="$EXISTING_WORKER_NAME"; fi
if [ -n "$EXISTING_DB_NAME" ]; then D1_NAME="$EXISTING_DB_NAME"; fi
if [ -n "$EXISTING_R2_NAME" ]; then R2_NAME="$EXISTING_R2_NAME"; fi

# ==============================================================================
# Step 2: Provision or Reuse D1 Database and R2 Bucket
# ==============================================================================
info "Step 2/8: Provisioning or reusing Cloudflare D1 ($D1_NAME) and R2 ($R2_NAME)"

DB_ID="$EXISTING_DB_ID"
HAS_R2=1

if ! is_placeholder_id "$DB_ID"; then
  ok "Reusing D1 database_id from existing worker/wrangler.jsonc ($DB_ID)"
elif [ "$DRY_RUN" -eq 1 ]; then
  DB_ID="dry-run-d1-uuid"
  info "[dry-run] Would check 'wrangler d1 list --json' for '$D1_NAME' and run 'wrangler d1 create $D1_NAME' if absent"
else
  D1_LIST_JSON="$(run_wrangler d1 list --json 2>/dev/null || printf '[]')"
  FOUND_DB_ID="$(node - "$D1_LIST_JSON" "$D1_NAME" <<'NODE'
const [raw, name] = process.argv.slice(2);
try {
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start >= 0 && end >= 0) {
    const arr = JSON.parse(raw.slice(start, end + 1));
    const hit = arr.find((d) => d && d.name === name);
    if (hit && hit.uuid) process.stdout.write(String(hit.uuid));
  }
} catch (_) {}
NODE
)"
  if [ -n "$FOUND_DB_ID" ]; then
    DB_ID="$FOUND_DB_ID"
    ok "Found existing D1 database '$D1_NAME' ($DB_ID)"
  else
    info "Creating D1 database '$D1_NAME'..."
    CREATE_OUT="$(run_wrangler d1 create "$D1_NAME" 2>&1)"
    DB_ID="$(node - "$CREATE_OUT" <<'NODE'
const s = process.argv[2] || '';
const m = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
if (m) process.stdout.write(m[0]);
NODE
)"
    if [ -z "$DB_ID" ]; then
      D1_LIST_JSON="$(run_wrangler d1 list --json 2>/dev/null || printf '[]')"
      DB_ID="$(node - "$D1_LIST_JSON" "$D1_NAME" <<'NODE'
const [raw, name] = process.argv.slice(2);
try {
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start >= 0 && end >= 0) {
    const arr = JSON.parse(raw.slice(start, end + 1));
    const hit = arr.find((d) => d && d.name === name);
    if (hit && hit.uuid) process.stdout.write(String(hit.uuid));
  }
} catch (_) {}
NODE
)"
    fi
    if [ -z "$DB_ID" ]; then
      err "Could not extract D1 database_id from wrangler output:"
      printf "%s\n" "$CREATE_OUT" >&2
      exit 1
    fi
    ok "Created D1 database '$D1_NAME' ($DB_ID)"
  fi
fi

if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would ensure R2 bucket '$R2_NAME' exists (optional for Chrome ML .crx)"
else
  R2_OUT="$(run_wrangler r2 bucket create "$R2_NAME" 2>&1 || true)"
  if printf "%s" "$R2_OUT" | grep -qiE "created bucket|already exists|10004"; then
    ok "R2 bucket '$R2_NAME' ready"
  elif printf "%s" "$R2_OUT" | grep -qiE "please enable r2|not enabled|10042"; then
    HAS_R2=0
    note "R2 is not enabled on this Cloudflare account yet; skipping optional ASSETS bucket (only needed for optional self-hosted Chrome ML .crx)."
  else
    # Verify whether bucket already exists via list
    if run_wrangler r2 bucket list 2>/dev/null | grep -q "$R2_NAME"; then
      ok "Reusing existing R2 bucket '$R2_NAME'"
    else
      HAS_R2=0
      note "Could not create optional R2 bucket '$R2_NAME'; continuing without R2 ASSETS binding."
    fi
  fi
fi

# ==============================================================================
# Step 3: Private MDM CA + Apple Push Certificate (Full / --add-mdm only)
# ==============================================================================
CERT_ID="$EXISTING_CERT_ID"
APNS_TOPIC="$EXISTING_APNS_TOPIC"
UPLOAD_CA_SECRETS=0

if [ "$MODE" = "full" ] || [ "$MODE" = "add-mdm" ]; then
  info "Step 3/8: Setting up private MDM CA and Apple Push Certificate (APNs)"

  if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] Would generate private MDM CA at $PKI_DIR/ca.crt and $PKI_DIR/ca.key (chmod 600) if missing"
    info "[dry-run] Would guide mdmcert.download + identity.apple.com/pushcert flow, scan ~/Downloads for .pem/.key"
    info "[dry-run] Would extract APNS_TOPIC via 'openssl x509 -noout -subject'"
    info "[dry-run] Would upload APNs mTLS cert via 'wrangler mtls-certificate upload --name $MTLS_CERT_NAME'"
    CERT_ID="dry-run-mtls-cert-uuid"
    APNS_TOPIC="com.apple.mgmt.External.dry-run-example"
    UPLOAD_CA_SECRETS=1
  else
    mkdir -p "$PKI_DIR"
    if [ -f "$PKI_DIR/ca.crt" ] && [ -f "$PKI_DIR/ca.key" ]; then
      ok "Reusing existing private MDM CA in $PKI_DIR/"
    else
      info "Generating private MDM CA ($PKI_DIR/ca.crt + $PKI_DIR/ca.key)..."
      openssl genrsa -out "$PKI_DIR/ca.key" 2048 2>/dev/null
      chmod 600 "$PKI_DIR/ca.key"
      openssl req -x509 -new -nodes -key "$PKI_DIR/ca.key" -sha256 -days 3650 \
        -subj "/CN=No Escape MDM CA" -out "$PKI_DIR/ca.crt" 2>/dev/null
      ok "Generated private MDM CA (ca.key permissions set to 600)"
    fi
    UPLOAD_CA_SECRETS=1

    cat <<'EOF'

------------------------------------------------------------------------------
BACKUP REMINDER: Keep an offline encrypted backup of pki/ (ca.crt, ca.key,
and your APNs cert/key). Enrolled Apple devices trust this private CA; losing
ca.key requires re-enrolling your Apple devices.
------------------------------------------------------------------------------

EOF

    NEED_APNS_UPLOAD=1
    if ! is_placeholder_id "$CERT_ID" && [ -n "$APNS_TOPIC" ]; then
      printf "Existing APNs mTLS certificate found in wrangler.jsonc (%s).\n" "$APNS_TOPIC"
      if [ -t 0 ]; then
        printf "Keep existing APNs certificate? [Y/n]: "
        read -r KEEP_APNS
        case "${KEEP_APNS:-Y}" in
          n|N|no|NO) NEED_APNS_UPLOAD=1 ;;
          *) NEED_APNS_UPLOAD=0 ;;
        esac
      else
        NEED_APNS_UPLOAD=0
      fi
    fi

    if [ "$NEED_APNS_UPLOAD" -eq 1 ]; then
      cat <<'EOF'
Free Apple MDM Push Certificate Steps (takes ~2 minutes with any free Apple ID):
  1. Visit https://mdmcert.download to obtain a vendor-signed CSR + private key (.key).
  2. Sign in to https://identity.apple.com/pushcert/ and upload the CSR to download
     your signed Apple Push Certificate (.pem).

EOF
      DEFAULT_CERT=""
      DEFAULT_KEY=""
      for cand in "$PKI_DIR/apns.pem" "$PKI_DIR"/*.pem "$HOME/Downloads"/MDM_*.pem "$HOME/Downloads"/*push*.pem "$HOME/Downloads"/apns.pem; do
        if [ -f "$cand" ]; then
          if openssl x509 -in "$cand" -noout -subject 2>/dev/null | grep -q "com.apple.mgmt"; then
            DEFAULT_CERT="$cand"
            break
          fi
        fi
      done
      for cand in "$PKI_DIR/apns.key" "$PKI_DIR"/*apns*.key "$HOME/Downloads"/*mdm*.key "$HOME/Downloads"/*push*.key "$HOME/Downloads"/apns.key "$HOME/Downloads"/mdmcert.key; do
        if [ -f "$cand" ]; then
          DEFAULT_KEY="$cand"
          break
        fi
      done

      APNS_CERT_PATH=""
      while [ -z "$APNS_CERT_PATH" ]; do
        if [ -n "$DEFAULT_CERT" ]; then
          printf "Path to Apple Push Certificate (.pem) [%s]: " "$DEFAULT_CERT"
        else
          printf "Path to Apple Push Certificate (.pem): "
        fi
        read -r RAW_CERT
        RAW_CERT="${RAW_CERT:-$DEFAULT_CERT}"
        CAND_CERT="$(expand_tilde "$RAW_CERT")"
        if [ -f "$CAND_CERT" ] && openssl x509 -in "$CAND_CERT" -noout >/dev/null 2>&1; then
          APNS_CERT_PATH="$CAND_CERT"
        else
          err "Could not read a valid X.509 PEM certificate at '$CAND_CERT'. Try again."
        fi
      done

      APNS_KEY_PATH=""
      while [ -z "$APNS_KEY_PATH" ]; do
        if [ -n "$DEFAULT_KEY" ]; then
          printf "Path to matching APNs private key (.key) [%s]: " "$DEFAULT_KEY"
        else
          printf "Path to matching APNs private key (.key): "
        fi
        read -r RAW_KEY
        RAW_KEY="${RAW_KEY:-$DEFAULT_KEY}"
        CAND_KEY="$(expand_tilde "$RAW_KEY")"
        if [ -f "$CAND_KEY" ] && openssl pkey -in "$CAND_KEY" -noout >/dev/null 2>&1; then
          APNS_KEY_PATH="$CAND_KEY"
        else
          err "Could not read a valid private key at '$CAND_KEY'. Try again."
        fi
      done

      APNS_TOPIC="$(extract_apns_topic "$APNS_CERT_PATH")"
      if [ -z "$APNS_TOPIC" ]; then
        err "Could not find a 'com.apple.mgmt.*' topic UID in $APNS_CERT_PATH."
        printf "Make sure you selected the signed Apple Push Certificate (.pem) from identity.apple.com/pushcert.\n" >&2
        exit 1
      fi
      ok "Extracted APNS_TOPIC: $APNS_TOPIC"

      info "Uploading APNs mTLS certificate to Cloudflare..."
      MTLS_OUT="$(run_wrangler mtls-certificate upload \
        --cert "$APNS_CERT_PATH" \
        --key "$APNS_KEY_PATH" \
        --name "$MTLS_CERT_NAME" 2>&1)"
      CERT_ID="$(node - "$MTLS_OUT" <<'NODE'
const s = process.argv[2] || '';
const m = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
if (m) process.stdout.write(m[0]);
NODE
)"
      if [ -z "$CERT_ID" ]; then
        MTLS_LIST="$(run_wrangler mtls-certificate list 2>/dev/null || true)"
        CERT_ID="$(node - "$MTLS_LIST" "$MTLS_CERT_NAME" <<'NODE'
const [raw, name] = process.argv.slice(2);
const lines = raw.split(/\r?\n/);
let lastId = '';
for (const line of lines) {
  const idMatch = line.match(/ID:\s*([0-9a-f-]{36})/i) || line.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (idMatch) lastId = idMatch[1];
  if (line.includes(name) && lastId) {
    process.stdout.write(lastId);
    process.exit(0);
  }
}
NODE
)"
      fi
      if [ -z "$CERT_ID" ]; then
        err "Failed to extract mTLS certificate_id from wrangler output:"
        printf "%s\n" "$MTLS_OUT" >&2
        exit 1
      fi
      ok "Uploaded APNs mTLS certificate ($CERT_ID)"
    fi
  fi
else
  info "Step 3/8: Skipping Apple MDM CA and APNs (Quick Start DNS-only mode)"
  note "You can upgrade anytime with: ./scripts/setup.sh --add-mdm"
fi

# ==============================================================================
# Step 4: Write / Merge worker/wrangler.jsonc
# ==============================================================================
info "Step 4/8: Writing local gitignored worker/wrangler.jsonc"
write_wrangler_jsonc "$WORKER_NAME" "$D1_NAME" "$DB_ID" "$HAS_R2" "$R2_NAME" "$CERT_ID" "$APNS_TOPIC"

# ==============================================================================
# Step 5: Initialize Remote D1 Schema
# ==============================================================================
info "Step 5/8: Applying D1 database schema (schema.sql)"
if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would run: wrangler d1 execute $D1_NAME --remote --file=schema.sql"
else
  run_wrangler d1 execute "$D1_NAME" --remote --file=schema.sql >/dev/null
  ok "Remote D1 schema initialized"
fi

# ==============================================================================
# Step 6: Deploy Worker (ensures Worker exists before secret uploads)
# ==============================================================================
info "Step 6/8: Deploying No Escape Worker to Cloudflare"
WORKER_URL=""
if [ "$DRY_RUN" -eq 1 ]; then
  WORKER_URL="https://${WORKER_NAME}.<your-subdomain>.workers.dev"
  info "[dry-run] Would run: wrangler deploy in $WORKER_DIR"
else
  DEPLOY_OUT="$(run_wrangler deploy 2>&1)"
  printf "%s\n" "$DEPLOY_OUT"
  WORKER_URL="$(node - "$DEPLOY_OUT" <<'NODE'
const s = process.argv[2] || '';
const m = s.match(/https:\/\/[a-zA-Z0-9._-]+\.workers\.dev/);
if (m) process.stdout.write(m[0]);
NODE
)"
  ok "Worker deployed${WORKER_URL:+ at $WORKER_URL}"
fi

# ==============================================================================
# Step 7: Upload Worker Secrets (ADMIN_TOKEN, optional MDM CA, optional Gateway)
# ==============================================================================
info "Step 7/8: Configuring Cloudflare Worker secrets"

GENERATED_ADMIN_TOKEN=""
if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would check existing Worker secrets; generate 32-byte hex ADMIN_TOKEN if unset and upload via 'wrangler secret put ADMIN_TOKEN'"
else
  if secret_exists "ADMIN_TOKEN"; then
    ok "ADMIN_TOKEN secret already configured on Worker (keeping existing value)"
  else
    GENERATED_ADMIN_TOKEN="$(openssl rand -hex 32)"
    put_secret_value "ADMIN_TOKEN" "$GENERATED_ADMIN_TOKEN"
  fi
fi

if [ "$UPLOAD_CA_SECRETS" -eq 1 ]; then
  put_secret_file "MDM_CA_CERT" "$PKI_DIR/ca.crt"
  put_secret_file "MDM_CA_KEY" "$PKI_DIR/ca.key"
fi

# Optional Cloudflare Zero Trust Gateway Free guided prompt
if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would offer optional prompt for Cloudflare Zero Trust Gateway Free secrets (CF_GATEWAY_ACCOUNT_ID, CF_GATEWAY_API_TOKEN, CF_GATEWAY_LIST_ID)"
elif [ -t 0 ]; then
  printf "\nOptional: Connect Cloudflare Zero Trust Gateway Free for unlimited DNS queries/day?\n"
  printf "Configure Gateway API sync secrets now? [y/N]: "
  read -r WANT_GW
  case "${WANT_GW:-N}" in
    y|Y|yes|YES)
      printf "  CF_GATEWAY_ACCOUNT_ID (leave blank to skip): "
      read -r GW_ACCT
      printf "  CF_GATEWAY_API_TOKEN (Zero Trust Gateway Edit token, leave blank to skip): "
      read -rs GW_TOK
      printf "\n"
      printf "  CF_GATEWAY_LIST_ID (Gateway Hostname List UUID, leave blank to skip): "
      read -r GW_LIST
      if [ -n "$GW_ACCT" ] && [ -n "$GW_TOK" ] && [ -n "$GW_LIST" ]; then
        put_secret_value "CF_GATEWAY_ACCOUNT_ID" "$GW_ACCT"
        put_secret_value "CF_GATEWAY_API_TOKEN" "$GW_TOK"
        put_secret_value "CF_GATEWAY_LIST_ID" "$GW_LIST"
      else
        note "Skipped Gateway API secrets (all three fields are needed for Cron sync). You can also paste your Gateway DoH URL in Dashboard -> Settings."
      fi
      ;;
    *)
      note "Skipped Gateway API sync (optional; can be added anytime in Dashboard -> Settings)."
      ;;
  esac
fi

# ==============================================================================
# Step 8: Live Health Check & Next Steps
# ==============================================================================
info "Step 8/8: Verifying live Worker /api/status"

if [ "$DRY_RUN" -eq 1 ]; then
  info "[dry-run] Would verify HTTP 200 from $WORKER_URL/api/status"
elif [ -n "$WORKER_URL" ]; then
  STATUS_JSON="$(curl -fsS --max-time 15 "$WORKER_URL/api/status" 2>/dev/null || true)"
  if [ -n "$STATUS_JSON" ] && printf "%s" "$STATUS_JSON" | grep -q '"runtime"'; then
    ok "Health check passed: $WORKER_URL/api/status returned HTTP 200"
  else
    note "Deployed cleanly; /api/status is still propagating (retry in a few seconds: curl $WORKER_URL/api/status)."
  fi
fi

if [ -n "$GENERATED_ADMIN_TOKEN" ]; then
  cat <<EOF

==============================================================================
SAVE YOUR ADMIN TOKEN NOW (shown once — store in your password manager)
ADMIN_TOKEN: $GENERATED_ADMIN_TOKEN
==============================================================================
EOF
fi

printf "\n%sSetup Complete%s\n" "$C_BOLD" "$C_RESET"
printf "  Dashboard URL:       %s\n" "${WORKER_URL:-https://<your-worker>.workers.dev}"
printf "  Encrypted DNS (DoH): %s/dns-query/<device-name>\n" "${WORKER_URL:-https://<your-worker>.workers.dev}"
printf "  Santa Sync Base URL: %s/santa/\n" "${WORKER_URL:-https://<your-worker>.workers.dev}"
printf "\nNext steps:\n"
printf "  1. Open the Dashboard URL, go to Settings, and paste your ADMIN_TOKEN.\n"
printf "  2. Point Encrypted DNS (DoH) on your devices to the DoH URL above (or your Cloudflare Gateway DoH URL).\n"
printf "  3. For Android Device Owner: open Devices -> Add Device -> Android (Device Owner) for zero-wipe ADB script or 6-tap QR.\n"
printf "  4. For Windows PC lockdown: open Devices -> Add Device -> Windows PC to download your .ps1 script.\n"
if [ "$MODE" = "quick" ]; then
  printf "  5. Want iPhone, iPad, and Mac Apple MDM later? Run: ./scripts/setup.sh --add-mdm\n"
else
  printf "  5. Enroll macOS / Supervised iPhone & iPad via Devices -> Add Device (see deploy/ENROLLMENT_GUIDE.md).\n"
fi
printf "  Docs: https://no-escape.pages.dev | https://github.com/evan1liu/no-escape\n"
printf "\n"
