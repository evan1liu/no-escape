#!/usr/bin/env bash
set -euo pipefail

# No Escape — Zero-Wipe Android Enterprise Device Owner Setup via ADB
#
# Installs com.noescape.dpc, activates Device Owner without factory resetting,
# pushes initial server URL + device token via com.noescape.dpc.CONFIGURE,
# and verifies Device Owner status and policy connectivity.
#
# Example:
#   ./scripts/android-lockdown.sh \
#     --server-url "https://no-escape.yourdomain.com" \
#     --device-token "<64-char-hex-token>"

DPC_PACKAGE="com.noescape.dpc"
DPC_COMPONENT="com.noescape.dpc/.NoEscapeDeviceAdminReceiver"
CONFIGURE_ACTION="com.noescape.dpc.CONFIGURE"
DEFAULT_APK_URL="https://github.com/evan1liu/no-escape/releases/latest/download/no-escape-dpc-release.apk"

SERVER_URL=""
DEVICE_TOKEN=""
APK_SOURCE=""
ADB_SERIAL=""
CHECK_ONLY=0
TMP_APK=""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

usage() {
  cat <<'EOF'
Usage: android-lockdown.sh [OPTIONS]

Zero-wipe Android Enterprise Device Owner provisioning for No Escape.

Options:
  --server-url URL       No Escape Worker URL (e.g. https://no-escape.yourdomain.com)
  --device-token TOKEN   64-character Android device bearer token from the dashboard
  --apk PATH_OR_URL      Local APK path or HTTPS download URL (optional; defaults to
                         local built APK if present, else latest GitHub release APK)
  --serial SERIAL        Target ADB device serial (when multiple devices are attached)
  --check-only           Inspect ADB connection, accounts, and Device Owner status only
  -h, --help             Show this help message

Prerequisites (zero-wipe mode):
  1. Enable Developer Options and USB Debugging on your Android device (Android 10+).
  2. Temporarily remove all Google / work accounts in Settings -> Accounts.
     (Android requires zero active accounts to grant Device Owner without factory reset;
      you can sign right back in immediately after activation finishes.)
  3. Connect via USB and tap "Allow USB debugging".
EOF
}

cleanup() {
  if [[ -n "${TMP_APK}" && -f "${TMP_APK}" ]]; then
    rm -f "${TMP_APK}"
  fi
}
trap cleanup EXIT

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-url)
      SERVER_URL="${2:-}"
      shift 2
      ;;
    --device-token)
      DEVICE_TOKEN="${2:-}"
      shift 2
      ;;
    --apk)
      APK_SOURCE="${2:-}"
      shift 2
      ;;
    --serial)
      ADB_SERIAL="${2:-}"
      shift 2
      ;;
    --check-only)
      CHECK_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown argument '$1'" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if ! command -v adb >/dev/null 2>&1; then
  echo "Error: 'adb' not found in PATH." >&2
  echo "Install Android platform-tools first (e.g. 'brew install android-platform-tools')." >&2
  exit 1
fi

adb_cmd() {
  if [[ -n "${ADB_SERIAL}" ]]; then
    adb -s "${ADB_SERIAL}" "$@"
  else
    adb "$@"
  fi
}

echo "==> Checking connected Android device via ADB..."
STATE="$(adb_cmd get-state 2>/dev/null || true)"
if [[ "${STATE}" != "device" ]]; then
  echo "Error: no authorized Android device found (adb state: '${STATE:-none}')." >&2
  echo "Connect your phone over USB, enable USB Debugging, and accept the RSA prompt." >&2
  adb devices -l >&2 || true
  exit 1
fi

MODEL="$(adb_cmd shell getprop ro.product.model | tr -d '\r')"
SDK_INT="$(adb_cmd shell getprop ro.build.version.sdk | tr -d '\r')"
ANDROID_VER="$(adb_cmd shell getprop ro.build.version.release | tr -d '\r')"
echo "    Connected: ${MODEL} (Android ${ANDROID_VER}, SDK ${SDK_INT})"

if [[ "${SDK_INT}" =~ ^[0-9]+$ ]] && (( SDK_INT < 29 )); then
  echo "Error: Android 10 (API 29) or newer is required (detected API ${SDK_INT})." >&2
  exit 1
fi

DPM_DUMP="$(adb_cmd shell dumpsys device_policy 2>/dev/null | tr -d '\r' || true)"
ALREADY_OWNER=0
if echo "${DPM_DUMP}" | grep -q "ComponentInfo{${DPC_COMPONENT}}"; then
  ALREADY_OWNER=1
  echo "    Device Owner: ACTIVE (${DPC_COMPONENT})"
else
  echo "    Device Owner: not yet active"
fi

INSTALLED=0
if adb_cmd shell pm list packages "${DPC_PACKAGE}" 2>/dev/null | tr -d '\r' | grep -qx "package:${DPC_PACKAGE}"; then
  INSTALLED=1
  echo "    DPC Package:  installed (${DPC_PACKAGE})"
else
  echo "    DPC Package:  not installed"
fi

ACCOUNT_COUNT="$(adb_cmd shell dumpsys account 2>/dev/null | tr -d '\r' | grep -c "Account {" || true)"
echo "    Active accounts on device: ${ACCOUNT_COUNT}"

if (( ALREADY_OWNER == 0 && ACCOUNT_COUNT > 0 )); then
  echo ""
  echo "WARNING: ${ACCOUNT_COUNT} account(s) detected on this device."
  echo "         Android blocks 'dpm set-device-owner' while any Google/work account is signed in."
  echo "         Open Settings -> Accounts, temporarily remove all accounts, re-run this script,"
  echo "         and sign right back in immediately afterward (zero data wipe)."
  echo ""
fi

if (( CHECK_ONLY == 1 )); then
  echo "Check complete (--check-only)."
  exit 0
fi

if [[ -z "${SERVER_URL}" || -z "${DEVICE_TOKEN}" ]]; then
  echo "Error: --server-url and --device-token are required (unless using --check-only)." >&2
  usage >&2
  exit 1
fi

# Normalize server URL (strip trailing slash, prepend https:// if omitted)
SERVER_URL="${SERVER_URL%/}"
if [[ ! "${SERVER_URL}" =~ ^https?:// ]]; then
  SERVER_URL="https://${SERVER_URL}"
fi

# Resolve APK path (explicit path/URL -> local build output -> GitHub Release)
resolve_apk() {
  if [[ -n "${APK_SOURCE}" ]]; then
    if [[ "${APK_SOURCE}" =~ ^https?:// ]]; then
      TMP_APK="$(mktemp /tmp/no-escape-dpc-XXXXXX.apk)"
      echo "==> Downloading No Escape DPC APK from ${APK_SOURCE}..." >&2
      curl -fsSL "${APK_SOURCE}" -o "${TMP_APK}"
      echo "${TMP_APK}"
      return
    fi
    if [[ ! -f "${APK_SOURCE}" ]]; then
      echo "Error: APK file not found at '${APK_SOURCE}'" >&2
      exit 1
    fi
    echo "${APK_SOURCE}"
    return
  fi

  local candidates=(
    "${REPO_ROOT}/android/app/build/outputs/apk/release/app-release.apk"
    "${REPO_ROOT}/android/app/build/outputs/apk/release/app-release-unsigned.apk"
    "${REPO_ROOT}/android/app/build/outputs/apk/debug/app-debug.apk"
  )
  for c in "${candidates[@]}"; do
    if [[ -f "${c}" ]]; then
      echo "${c}"
      return
    fi
  done

  TMP_APK="$(mktemp /tmp/no-escape-dpc-XXXXXX.apk)"
  echo "==> Downloading No Escape DPC APK from ${DEFAULT_APK_URL}..." >&2
  curl -fsSL "${DEFAULT_APK_URL}" -o "${TMP_APK}"
  echo "${TMP_APK}"
}

APK_PATH="$(resolve_apk)"
echo "==> Installing No Escape DPC (${APK_PATH})..."
adb_cmd install -r "${APK_PATH}"

if (( ALREADY_OWNER == 0 )); then
  echo "==> Activating Android Enterprise Device Owner (${DPC_COMPONENT})..."
  if ! adb_cmd shell dpm set-device-owner "${DPC_COMPONENT}"; then
    echo "" >&2
    echo "Error: 'dpm set-device-owner' failed." >&2
    echo "Make sure all Google/work accounts and secondary users are temporarily removed in" >&2
    echo "Settings -> Accounts (and Settings -> System -> Multiple users), then re-run." >&2
    exit 1
  fi
else
  echo "==> Device Owner already active; skipping set-device-owner."
fi

echo "==> Pushing initial No Escape configuration via ${CONFIGURE_ACTION}..."
BROADCAST_OUT="$(adb_cmd shell am broadcast \
  -a "${CONFIGURE_ACTION}" \
  --es server_url "${SERVER_URL}" \
  --es device_token "${DEVICE_TOKEN}" \
  -p "${DPC_PACKAGE}" 2>&1 | tr -d '\r')"
echo "${BROADCAST_OUT}"

if echo "${BROADCAST_OUT}" | grep -q "rejected_locked"; then
  echo "Error: device is currently locked; reconfiguration was rejected by No Escape DPC." >&2
  exit 1
elif echo "${BROADCAST_OUT}" | grep -q "rejected_already_configured"; then
  echo "Note: No Escape DPC is already enrolled on this device (existing configuration preserved)."
fi

echo "==> Verifying Device Owner status..."
if ! adb_cmd shell dumpsys device_policy 2>/dev/null | tr -d '\r' | grep -q "ComponentInfo{${DPC_COMPONENT}}"; then
  echo "Error: Device Owner verification failed — ${DPC_COMPONENT} not found in dumpsys device_policy." >&2
  exit 1
fi
echo "    Verified: ${DPC_COMPONENT} is Device Owner."

if command -v curl >/dev/null 2>&1; then
  echo "==> Verifying Worker /api/android/policy connectivity..."
  HTTP_CODE="$(curl -sS -o /dev/null -w '%{http_code}' \
    -H "Authorization: Bearer ${DEVICE_TOKEN}" \
    "${SERVER_URL}/api/android/policy" || echo "000")"
  if [[ "${HTTP_CODE}" == "200" ]]; then
    echo "    Verified: Worker returned HTTP 200 for /api/android/policy."
  else
    echo "Warning: Worker returned HTTP ${HTTP_CODE} for ${SERVER_URL}/api/android/policy." >&2
  fi
fi

# Launch status UI on device
adb_cmd shell am start -n "${DPC_PACKAGE}/.MainActivity" >/dev/null 2>&1 || true

echo ""
echo "Done! No Escape Android Device Owner is active on ${MODEL}."
echo "You can now sign back into your Google/work accounts in Settings -> Accounts."
