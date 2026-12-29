import * as db from './db.ts';
import {
  getLocalClock,
  isSessionActiveAt,
  normalizeAndroidPackage,
  normalizeDomain,
  sessionAppliesToDevice,
} from './policy.ts';
import type {
  AndroidDeviceMeta,
  AndroidPolicyResponse,
  AndroidRestrictions,
  AppSettings,
  Blocklist,
  DeviceRecord,
  Env,
  Session,
} from './types.ts';

export const ANDROID_DPC_PACKAGE = 'com.noescape.dpc';
export const ANDROID_DPC_COMPONENT = 'com.noescape.dpc/.NoEscapeDeviceAdminReceiver';
export const ANDROID_CONFIGURE_ACTION = 'com.noescape.dpc.CONFIGURE';
export const DEFAULT_ANDROID_APK_URL =
  'https://github.com/evan1liu/no-escape/releases/latest/download/no-escape-dpc-release.apk';

export const ANDROID_PACKAGE_PRESETS: ReadonlyArray<{ label: string; package_id: string }> = [
  { label: 'TikTok', package_id: 'com.zhiliaoapp.musically' },
  { label: 'Instagram', package_id: 'com.instagram.android' },
  { label: 'X (Twitter)', package_id: 'com.twitter.android' },
  { label: 'YouTube', package_id: 'com.google.android.youtube' },
  { label: 'Reddit', package_id: 'com.reddit.frontpage' },
  { label: 'Discord', package_id: 'com.discord' },
  { label: 'Twitch', package_id: 'tv.twitch.android.app' },
  { label: 'Snapchat', package_id: 'com.snapchat.android' },
  { label: 'Facebook', package_id: 'com.facebook.katana' },
  { label: 'Chrome', package_id: 'com.android.chrome' },
];

const RESTRICTION_KEYS: ReadonlyArray<keyof AndroidRestrictions> = [
  'disallow_config_private_dns',
  'disallow_config_vpn',
  'disallow_config_date_time',
  'disallow_safe_boot',
  'disallow_factory_reset',
  'disallow_uninstall_dpc',
  'disallow_install_unknown_sources',
  'disallow_debugging_features',
];

export function generateAndroidDeviceToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseAndroidMeta(raw: string | null | undefined): AndroidDeviceMeta {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as AndroidDeviceMeta)
      : {};
  } catch {
    return {};
  }
}

export function extractAndroidBearerToken(request: Request): string {
  const auth = request.headers.get('authorization')?.trim() || '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(auth);
  if (bearerMatch && bearerMatch[1].trim()) {
    return bearerMatch[1].trim();
  }
  const url = new URL(request.url);
  const queryToken = url.searchParams.get('token')?.trim() || '';
  return queryToken;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function authenticateAndroidDevice(request: Request, env: Env): Promise<DeviceRecord | null> {
  const token = extractAndroidBearerToken(request);
  if (!token) return null;
  const dev = await db.getDeviceByToken(env.DB, token);
  if (!dev || !dev.token_hex) return null;
  if (!constantTimeEqual(dev.token_hex, token)) return null;
  return dev;
}

export function resolvePrivateDnsHost(settings: AppSettings): string | null {
  const explicit = normalizeDomain(settings.android_private_dns_host || '');
  if (explicit) return explicit;
  const gw = (settings.gateway_doh_url || '').trim();
  if (gw) {
    try {
      const u = new URL(gw);
      const h = normalizeDomain(u.hostname);
      if (h) return h;
    } catch {
      // Ignore malformed gateway URL
    }
  }
  return null;
}

export function hasActiveLockedSessionForDevice(
  now: Date,
  settings: AppSettings,
  sessions: Session[],
  deviceId: string,
  platform: string,
): boolean {
  const nowUnix = Math.floor(now.getTime() / 1000);
  const clock = getLocalClock(now, settings.timezone);
  for (const s of sessions) {
    if (!s.locked) continue;
    if (!sessionAppliesToDevice(s, deviceId, platform)) continue;
    const res = isSessionActiveAt(s, nowUnix, clock.weekday, clock.minuteOfDay);
    if (res.active) return true;
  }
  return false;
}

export function verifyAndroidDeviceEditAllowed(
  existingMeta: AndroidDeviceMeta,
  nextMeta: AndroidDeviceMeta,
  isLocked: boolean,
  appendOnlyMode: boolean,
): { ok: true } | { ok: false; status: number; reason: string } {
  if (!isLocked && !appendOnlyMode) return { ok: true };
  const status = appendOnlyMode ? 403 : 423;

  const prevPkgs = new Set(
    (existingMeta.android_packages || []).map(normalizeAndroidPackage).filter(Boolean),
  );
  const nextPkgs = new Set(
    (nextMeta.android_packages || []).map(normalizeAndroidPackage).filter(Boolean),
  );
  for (const pkg of prevPkgs) {
    if (!nextPkgs.has(pkg)) {
      return {
        ok: false,
        status,
        reason: `Cannot remove blocked Android package '${pkg}' from this device while a locked session is active.`,
      };
    }
  }

  const prevRest = existingMeta.restrictions || {};
  const nextRest = nextMeta.restrictions || {};
  for (const key of RESTRICTION_KEYS) {
    if (prevRest[key] === true && nextRest[key] === false) {
      return {
        ok: false,
        status,
        reason: `Cannot weaken Android restriction '${key}' while a locked session is active.`,
      };
    }
  }

  return { ok: true };
}

export function buildAndroidPolicyPayload(
  now: Date,
  dev: DeviceRecord,
  settings: AppSettings,
  blocklists: Blocklist[],
  sessions: Session[],
  host: string,
): AndroidPolicyResponse {
  const nowUnix = Math.floor(now.getTime() / 1000);
  const clock = getLocalClock(now, settings.timezone);
  const meta = parseAndroidMeta(dev.android_meta_json);
  const blById = new Map<string, Blocklist>();
  for (const b of blocklists) blById.set(b.id, b);

  const activeSessions: Array<{ id: string; name: string; ends_at: number | null }> = [];
  const blockedPackages = new Set<string>(
    (meta.android_packages || []).map(normalizeAndroidPackage).filter(Boolean),
  );
  const blockedDomains = new Set<string>();
  let hasLockedActiveSession = false;
  let maxUpdatedSec = 0;

  for (const s of sessions) {
    if (!sessionAppliesToDevice(s, dev.udid, dev.platform)) continue;
    const res = isSessionActiveAt(s, nowUnix, clock.weekday, clock.minuteOfDay);
    if (!res.active) continue;
    if (s.updated_at > maxUpdatedSec) maxUpdatedSec = s.updated_at;
    if (s.locked) hasLockedActiveSession = true;

    activeSessions.push({
      id: s.id,
      name: s.name,
      ends_at: res.endsAtMs,
    });

    for (const bid of s.blocklist_ids) {
      const bl = blById.get(bid);
      if (!bl) continue;
      if (bl.updated_at > maxUpdatedSec) maxUpdatedSec = bl.updated_at;
      for (const pkg of bl.android_packages || []) {
        const np = normalizeAndroidPackage(pkg);
        if (np) blockedPackages.add(np);
      }
      for (const d of bl.domains || []) {
        const nd = normalizeDomain(d);
        if (nd) blockedDomains.add(nd);
      }
    }
  }

  if (settings.adult_shield_enabled || activeSessions.length > 0) {
    for (const d of settings.anti_bypass_domains || []) {
      const nd = normalizeDomain(d);
      if (nd) blockedDomains.add(nd);
    }
    for (const pkg of settings.anti_bypass_android_packages || []) {
      const np = normalizeAndroidPackage(pkg);
      if (np) blockedPackages.add(np);
    }
  }

  const locked = hasLockedActiveSession || settings.append_only_mode;
  const baseRest = meta.restrictions || {};
  const restrictions: AndroidRestrictions = locked
    ? {
        disallow_config_private_dns: true,
        disallow_config_vpn: true,
        disallow_config_date_time: true,
        disallow_safe_boot: true,
        disallow_factory_reset: true,
        disallow_uninstall_dpc: true,
        disallow_install_unknown_sources: true,
        disallow_debugging_features: Boolean(baseRest.disallow_debugging_features),
      }
    : {
        disallow_config_private_dns: Boolean(
          baseRest.disallow_config_private_dns || settings.adult_shield_enabled,
        ),
        disallow_config_vpn: Boolean(baseRest.disallow_config_vpn || settings.adult_shield_enabled),
        disallow_config_date_time: Boolean(baseRest.disallow_config_date_time),
        disallow_safe_boot: Boolean(baseRest.disallow_safe_boot),
        disallow_factory_reset: Boolean(baseRest.disallow_factory_reset),
        disallow_uninstall_dpc:
          baseRest.disallow_uninstall_dpc !== undefined ? Boolean(baseRest.disallow_uninstall_dpc) : true,
        disallow_install_unknown_sources: Boolean(baseRest.disallow_install_unknown_sources),
        disallow_debugging_features: Boolean(baseRest.disallow_debugging_features),
      };

  const serverHost = host || settings.server_hostname || '';
  const pollInterval =
    typeof meta.poll_interval_seconds === 'number' && meta.poll_interval_seconds >= 15
      ? Math.min(3600, Math.round(meta.poll_interval_seconds))
      : 60;

  return {
    version: 1,
    device_id: dev.udid,
    server_host: serverHost,
    locked,
    active_sessions: activeSessions,
    blocked_packages: Array.from(blockedPackages).sort(),
    blocked_domains: Array.from(blockedDomains).sort(),
    private_dns_host: resolvePrivateDnsHost(settings),
    doh_url: `https://${serverHost}/dns-query/${encodeURIComponent(dev.udid)}`,
    restrictions,
    poll_interval_seconds: pollInterval,
    updated_at: maxUpdatedSec > 0 ? maxUpdatedSec * 1000 : now.getTime(),
  };
}

export async function handleAndroidPolicy(
  request: Request,
  env: Env,
  host: string,
): Promise<Response> {
  const dev = await authenticateAndroidDevice(request, env);
  if (!dev) {
    return Response.json(
      { error: 'Unauthorized — missing or invalid Android device token.' },
      { status: 401 },
    );
  }

  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);

  const payload = buildAndroidPolicyPayload(new Date(), dev, settings, blocklists, sessions, host);
  return Response.json(payload, {
    status: 200,
    headers: { 'cache-control': 'no-store' },
  });
}

export async function handleAndroidCheckin(request: Request, env: Env): Promise<Response> {
  const dev = await authenticateAndroidDevice(request, env);
  if (!dev) {
    return Response.json(
      { error: 'Unauthorized — missing or invalid Android device token.' },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const existingMeta = parseAndroidMeta(dev.android_meta_json);

  const nextMeta: AndroidDeviceMeta = {
    ...existingMeta,
    dpc_version:
      typeof body.dpc_version === 'string' && body.dpc_version.trim()
        ? body.dpc_version.trim().slice(0, 64)
        : existingMeta.dpc_version,
    device_owner_active:
      typeof body.device_owner_active === 'boolean'
        ? body.device_owner_active
        : existingMeta.device_owner_active,
    hidden_packages_count:
      typeof body.hidden_packages_count === 'number' && Number.isFinite(body.hidden_packages_count)
        ? Math.max(0, Math.floor(body.hidden_packages_count))
        : existingMeta.hidden_packages_count,
    private_dns_mode:
      typeof body.private_dns_mode === 'string' && body.private_dns_mode.trim()
        ? body.private_dns_mode.trim().slice(0, 32)
        : existingMeta.private_dns_mode,
    android_sdk:
      typeof body.android_sdk === 'number' && Number.isFinite(body.android_sdk)
        ? Math.max(0, Math.floor(body.android_sdk))
        : existingMeta.android_sdk,
    last_checkin_at: nowMs,
  };

  await db.updateAndroidDeviceMeta(env.DB, dev.udid, nextMeta, nowSec);
  await db.recordEvent(
    env.DB,
    'android_checkin',
    dev.udid,
    `DPC ${nextMeta.dpc_version || 'unknown'} (owner=${nextMeta.device_owner_active ? 'yes' : 'no'}, hidden=${nextMeta.hidden_packages_count ?? 0}, sdk=${nextMeta.android_sdk ?? '?'})`,
  );

  return Response.json({ ok: true, server_time: nowMs });
}

export function buildAndroidProvisioningQr(
  dev: DeviceRecord,
  settings: AppSettings,
  host: string,
): Record<string, unknown> {
  const serverUrl = `https://${host || settings.server_hostname}`;
  const apkUrl = (settings.android_apk_url || DEFAULT_ANDROID_APK_URL).trim() || DEFAULT_ANDROID_APK_URL;
  return {
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME': ANDROID_DPC_COMPONENT,
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION': apkUrl,
    'android.app.extra.PROVISIONING_SKIP_ENCRYPTION': false,
    'android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED': true,
    'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': {
      server_url: serverUrl,
      device_token: dev.token_hex,
      device_id: dev.udid,
    },
  };
}

export async function handleAndroidProvisioningQr(
  env: Env,
  host: string,
  deviceId: string,
): Promise<Response> {
  const dev = await db.getDevice(env.DB, deviceId);
  if (!dev || dev.platform.toLowerCase() !== 'android') {
    return Response.json({ error: 'Android device not found' }, { status: 404 });
  }
  const settings = await db.loadSettings(env.DB);
  return Response.json(buildAndroidProvisioningQr(dev, settings, host), {
    status: 200,
    headers: { 'cache-control': 'no-store' },
  });
}

function shellQuote(val: string): string {
  return `'${val.replace(/'/g, `'\\''`)}'`;
}

export function buildAndroidSetupScript(
  dev: DeviceRecord,
  settings: AppSettings,
  host: string,
): string {
  const serverUrl = `https://${host || settings.server_hostname}`;
  const apkUrl = (settings.android_apk_url || DEFAULT_ANDROID_APK_URL).trim() || DEFAULT_ANDROID_APK_URL;
  const safeName = dev.name || dev.udid;

  return `#!/usr/bin/env bash
set -euo pipefail

# No Escape — Android Enterprise Device Owner Setup (Zero Wipe via ADB)
# Device: ${safeName} (${dev.udid})
#
# Prerequisites:
#   1. Enable Developer Options & USB Debugging on your Android device.
#   2. Temporarily remove all Google / work accounts in Settings -> Accounts
#      (Android requires zero accounts to grant Device Owner without wiping;
#      you can sign right back into all accounts immediately after this finishes).
#   3. Connect your Android device over USB and tap "Allow USB debugging".

SERVER_URL=${shellQuote(serverUrl)}
DEVICE_TOKEN=${shellQuote(dev.token_hex)}
APK_URL=${shellQuote(apkUrl)}
APK_PATH="\${1:-}"

if ! command -v adb >/dev/null 2>&1; then
  echo "Error: adb not found. Install Android platform-tools (e.g. brew install android-platform-tools)." >&2
  exit 1
fi

echo "==> Checking connected Android device..."
adb wait-for-device
adb get-state >/dev/null

TMP_APK=""
if [ -z "$APK_PATH" ]; then
  TMP_APK="$(mktemp /tmp/no-escape-dpc-XXXXXX.apk)"
  trap 'rm -f "$TMP_APK"' EXIT
  echo "==> Downloading No Escape DPC APK from $APK_URL..."
  curl -fsSL "$APK_URL" -o "$TMP_APK"
  APK_PATH="$TMP_APK"
fi

echo "==> Installing No Escape DPC..."
adb install -r "$APK_PATH"

echo "==> Granting Android Enterprise Device Owner (zero wipe)..."
adb shell dpm set-device-owner ${ANDROID_DPC_COMPONENT}

echo "==> Configuring No Escape server URL and device token..."
adb shell am broadcast -a ${ANDROID_CONFIGURE_ACTION} \\
  --es server_url "$SERVER_URL" \\
  --es device_token "$DEVICE_TOKEN" \\
  -p ${ANDROID_DPC_PACKAGE}

echo ""
echo "Done! No Escape Device Owner is active on ${safeName}."
echo "You can now sign back into your Google/work accounts in Settings -> Accounts."
`;
}

export async function handleAndroidSetupScript(
  env: Env,
  host: string,
  deviceId: string,
): Promise<Response> {
  const dev = await db.getDevice(env.DB, deviceId);
  if (!dev || dev.platform.toLowerCase() !== 'android') {
    return Response.json({ error: 'Android device not found' }, { status: 404 });
  }
  const settings = await db.loadSettings(env.DB);
  const script = buildAndroidSetupScript(dev, settings, host);
  return new Response(script, {
    status: 200,
    headers: {
      'content-type': 'text/x-shellscript; charset=utf-8',
      'content-disposition': `attachment; filename="no-escape-android-setup-${dev.udid}.sh"`,
      'cache-control': 'no-store',
    },
  });
}
