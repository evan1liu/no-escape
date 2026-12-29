#!/usr/bin/env bash
# install-vm.sh — Optional legacy Linux VPS installer for the Rust binary
# (Recommended default is $0 zero-VM Cloudflare Workers — see worker/README.md.)
# Run as root (sudo ./deploy/install-vm.sh) on your Linux VPS after building target/release/no-escape.
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEST="/opt/no-escape"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run with sudo: sudo $0" >&2
  exit 1
fi

id -u noescape >/dev/null 2>&1 || useradd --system --home-dir "$DEST" --shell /usr/sbin/nologin noescape

mkdir -p "$DEST"/{config,data,pki}
cp "$SRC_DIR/target/release/no-escape" "$DEST/no-escape"
chmod 755 "$DEST/no-escape"

if [[ ! -f "$DEST/config/policy.toml" ]]; then
  if [[ -f "$SRC_DIR/config/policy.toml" ]]; then
    cp "$SRC_DIR/config/policy.toml" "$DEST/config/policy.toml"
  else
    cp "$SRC_DIR/config/policy.example.toml" "$DEST/config/policy.toml"
  fi
fi

if [[ ! -f "$DEST/no-escape.env" ]]; then
  TOK=$(openssl rand -hex 24)
  echo "NO_ESCAPE_ADMIN_TOKEN=$TOK" > "$DEST/no-escape.env"
  chmod 600 "$DEST/no-escape.env"
  echo "Generated admin token in $DEST/no-escape.env (save this to your password manager!):"
  echo "  $TOK"
fi

chown -R noescape:noescape "$DEST"
cp "$SRC_DIR/deploy/no-escape.service" /etc/systemd/system/no-escape.service
systemctl daemon-reload
systemctl enable no-escape.service

echo ""
echo "Installed to $DEST."
echo "Next steps:"
echo "  1. Edit $DEST/config/policy.toml (set server_hostname + your Mac desktop apps)."
echo "  2. Put your free Apple APNs Push Cert in $DEST/pki/apns.pem and $DEST/pki/apns.key."
echo "  3. Generate profiles: $DEST/no-escape generate-profiles --config $DEST/config/policy.toml --host <your-host> --apns-topic <topic> --pki-dir $DEST/pki --out $DEST/generated-profiles"
echo "  4. Start server: systemctl start no-escape && systemctl status no-escape"
echo "  5. Point Cloudflare Tunnel hostname -> http://127.0.0.1:8443"
