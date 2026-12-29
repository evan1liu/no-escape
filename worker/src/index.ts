import {
  buildAndroidProvisioningQr,
  generateAndroidDeviceToken,
  handleAndroidCheckin,
  handleAndroidPolicy,
  handleAndroidProvisioningQr,
  handleAndroidSetupScript,
  hasActiveLockedSessionForDevice,
  parseAndroidMeta,
  resolvePrivateDnsHost,
  verifyAndroidDeviceEditAllowed,
} from './android.ts';
import { generateDeviceP12 } from './crypto.ts';
import * as db from './db.ts';
import { decodeBase64Url, handleDohWire } from './doh.ts';
import { syncCloudflareGateway } from './gateway.ts';
import {
  handleMdmCheckin,
  handleMdmConnect,
  pushManagedAppUpdate,
  reconcileAllDevices,
  reconcileManagedAppFeeds,
  wakeDevice,
} from './mdm.ts';
import {
  evaluatePolicy,
  normalizeAndroidPackage,
  normalizeDomain,
  verifyBlocklistEditAllowed,
} from './policy.ts';
import * as profiles from './profiles.ts';
import { handleSanta } from './santa.ts';
import { DASHBOARD_HTML } from './ui.ts';
import type {
  AndroidDeviceMeta,
  AndroidRestrictions,
  AppSettings,
  Blocklist,
  DeviceRecord,
  Env,
  SantaRuleSpec,
  Session,
  SessionKind,
  SetupStatus,
} from './types.ts';

export function getSetupStatus(env: Env, settings: AppSettings): SetupStatus {
  const adminTokenConfigured = Boolean(env.ADMIN_TOKEN?.trim());
  const mdmCaConfigured = Boolean(env.MDM_CA_CERT?.trim() && env.MDM_CA_KEY?.trim());
  const apnsConfigured = Boolean(env.APNS_CERT && env.APNS_TOPIC?.trim());
  const gatewayConfigured = Boolean(
    (env.CF_GATEWAY_ACCOUNT_ID?.trim() &&
      env.CF_GATEWAY_API_TOKEN?.trim() &&
      env.CF_GATEWAY_LIST_ID?.trim()) ||
      settings.gateway_doh_url?.trim(),
  );
  return {
    admin_token_configured: adminTokenConfigured,
    mdm_ca_configured: mdmCaConfigured,
    apns_configured: apnsConfigured,
    gateway_configured: gatewayConfigured,
    apple_mdm_ready: mdmCaConfigured && apnsConfigured,
  };
}

function checkAuth(env: Env, req: Request): Response | null {
  const expected = env.ADMIN_TOKEN?.trim();
  if (!expected) return null;
  const supplied =
    req.headers.get('x-no-escape-token')?.trim() ||
    req.headers.get('x-fortress-token')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';
  if (supplied === expected) return null;
  return Response.json(
    { error: 'Unauthorized — enter your No Escape admin token in Settings.' },
    { status: 401 },
  );
}

function slugify(input: string, fallback = 'item'): string {
  const s = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return s || fallback;
}

function toSafeDevice(d: DeviceRecord): Record<string, unknown> {
  const isAndroid = d.platform.toLowerCase() === 'android';
  return {
    udid: d.udid,
    id: d.udid,
    name: d.name,
    platform: d.platform,
    last_seen: d.last_seen,
    last_policy_hash: d.last_policy_hash,
    last_base_hash: d.last_base_hash,
    has_push_token: Boolean(d.token_hex && d.push_magic),
    installed_apps: (() => {
      try {
        return JSON.parse(d.installed_apps_json || '[]');
      } catch {
        return [];
      }
    })(),
    ...(isAndroid ? { android_meta: parseAndroidMeta(d.android_meta_json) } : {}),
  };
}

async function handleStatus(env: Env, host: string): Promise<Response> {
  const [settings, blocklists, sessions, devices, recent_events] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
    db.listDevices(env.DB),
    db.recentEvents(env.DB, 30),
  ]);
  if (host && settings.server_hostname !== host) {
    await db.saveSettingsPatch(env.DB, { server_hostname: host }).catch(() => {});
    settings.server_hostname = host;
  }
  const effective = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  // Never expose APNs push_magic, APNs token_hex, or Android device bearer token to the browser UI
  const safeDevices = devices.map(toSafeDevice);
  const setup_status = getSetupStatus(env, settings);

  return Response.json({
    server_hostname: host,
    runtime: 'cloudflare-workers',
    auth_required: setup_status.admin_token_configured,
    setup_status,
    effective,
    sessions,
    blocklists,
    devices: safeDevices,
    settings,
    recent_events,
  });
}

async function handleCreateSession(request: Request, env: Env, host: string): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.name || 'Focus Session').trim() || 'Focus Session';
  const kindRaw = String(body.kind || 'instant');
  const kind: SessionKind =
    kindRaw === 'recurring' || kindRaw === 'permanent' ? kindRaw : 'instant';
  const blocklistIds = Array.isArray(body.blocklist_ids)
    ? body.blocklist_ids.map(String).filter(Boolean)
    : [];
  const allWebsites = Boolean(body.all_websites);
  if (!allWebsites && blocklistIds.length === 0) {
    return Response.json(
      { error: 'Pick at least one blocklist or enable All Websites.' },
      { status: 400 },
    );
  }

  const nowUnix = Math.floor(Date.now() / 1000);
  let startsAt = 0;
  let endsAt = 0;
  if (kind === 'instant') {
    const mins = Math.max(1, Math.min(1440, Number(body.duration_minutes || 60)));
    startsAt = nowUnix;
    endsAt = nowUnix + mins * 60;
  }

  const sess: Session = {
    id: `${slugify(name, 'session')}-${crypto.randomUUID().slice(0, 6)}`,
    name,
    kind,
    blocklist_ids: blocklistIds,
    all_websites: allWebsites,
    devices: Array.isArray(body.devices) && body.devices.length ? body.devices.map(String) : ['all'],
    days:
      Array.isArray(body.days) && body.days.length
        ? body.days.map(String)
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    start_hhmm: String(body.start_hhmm || '09:00'),
    end_hhmm: String(body.end_hhmm || '17:00'),
    starts_at: startsAt,
    ends_at: endsAt,
    locked: body.locked === undefined ? true : Boolean(body.locked),
    enabled: body.enabled === undefined ? true : Boolean(body.enabled),
    created_at: nowUnix,
    updated_at: nowUnix,
  };

  await db.upsertSession(env.DB, sess);
  await db.recordEvent(env.DB, 'session', 'owner', `Created ${sess.kind} session '${sess.name}'`);
  const rec = await reconcileAllDevices(env, host, false);
  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);
  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  await syncCloudflareGateway(env, eff).catch(() => false);

  return Response.json({ ok: true, session: sess, reconciled: rec });
}

async function handleUpdateSession(
  request: Request,
  env: Env,
  host: string,
  id: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);
  const existing = sessions.find((s) => s.id === id);
  if (!existing) return Response.json({ error: 'Session not found' }, { status: 404 });

  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  const isActiveLocked = eff.locked_session_ids.includes(id);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const nextEnabled = body.enabled === undefined ? existing.enabled : Boolean(body.enabled);
  const nextLocked = body.locked === undefined ? existing.locked : Boolean(body.locked);
  const nextAllWeb = body.all_websites === undefined ? existing.all_websites : Boolean(body.all_websites);
  const nextBlocklists = Array.isArray(body.blocklist_ids)
    ? body.blocklist_ids.map(String).filter(Boolean)
    : existing.blocklist_ids;

  if (isActiveLocked || settings.append_only_mode) {
    // Tightening an active locked session (adding blocklists, extending duration, enabling all_websites) is OK;
    // disabling, unlocking, shortening, or removing blocklists is forbidden.
    if (!nextEnabled || !nextLocked) {
      return Response.json(
        { error: 'This locked session is active and cannot be disabled or unlocked early.' },
        { status: 423 },
      );
    }
    if (existing.all_websites && !nextAllWeb) {
      return Response.json(
        { error: 'Cannot disable All Websites on an active locked session.' },
        { status: 423 },
      );
    }
    const nextSet = new Set(nextBlocklists);
    for (const prevId of existing.blocklist_ids) {
      if (!nextSet.has(prevId)) {
        return Response.json(
          { error: 'Cannot remove blocklists from an active locked session.' },
          { status: 423 },
        );
      }
    }
  }

  const nowUnix = Math.floor(Date.now() / 1000);
  const updated: Session = {
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() || existing.name : existing.name,
    kind:
      !isActiveLocked && (body.kind === 'instant' || body.kind === 'recurring' || body.kind === 'permanent')
        ? body.kind
        : existing.kind,
    blocklist_ids: nextBlocklists,
    all_websites: nextAllWeb,
    devices: Array.isArray(body.devices) && body.devices.length ? body.devices.map(String) : existing.devices,
    days:
      !isActiveLocked && Array.isArray(body.days) && body.days.length
        ? body.days.map(String)
        : existing.days,
    start_hhmm: !isActiveLocked && body.start_hhmm ? String(body.start_hhmm) : existing.start_hhmm,
    end_hhmm: !isActiveLocked && body.end_hhmm ? String(body.end_hhmm) : existing.end_hhmm,
    locked: nextLocked,
    enabled: nextEnabled,
    updated_at: nowUnix,
  };

  if (updated.kind === 'instant' && typeof body.extend_minutes === 'number' && body.extend_minutes > 0) {
    updated.ends_at = Math.max(nowUnix, updated.ends_at) + Math.min(1440, body.extend_minutes) * 60;
  }

  await db.upsertSession(env.DB, updated);
  await db.recordEvent(env.DB, 'session', 'owner', `Updated session '${updated.name}'`);
  const rec = await reconcileAllDevices(env, host, false);
  const nextSessions = await db.listSessions(env.DB);
  const nextEff = await evaluatePolicy(new Date(), settings, blocklists, nextSessions, host);
  await syncCloudflareGateway(env, nextEff).catch(() => false);
  return Response.json({ ok: true, session: updated, reconciled: rec });
}

async function handleDeleteSession(
  request: Request,
  env: Env,
  host: string,
  id: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);
  const existing = sessions.find((s) => s.id === id);
  if (!existing) return Response.json({ error: 'Session not found' }, { status: 404 });

  if (settings.append_only_mode) {
    return Response.json({ error: 'Append-only mode is active; deleting sessions is disabled.' }, { status: 403 });
  }
  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  if (eff.locked_session_ids.includes(id)) {
    return Response.json(
      { error: 'Cannot stop or delete an active locked session early.' },
      { status: 423 },
    );
  }

  await db.deleteSession(env.DB, id);
  await db.recordEvent(env.DB, 'session', 'owner', `Deleted session '${existing.name}'`);
  const rec = await reconcileAllDevices(env, host, false);
  const nextSessions = await db.listSessions(env.DB);
  const nextEff = await evaluatePolicy(new Date(), settings, blocklists, nextSessions, host);
  await syncCloudflareGateway(env, nextEff).catch(() => false);
  return Response.json({ ok: true, reconciled: rec });
}

async function handleCreateBlocklist(request: Request, env: Env): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.name || '').trim();
  if (!name) return Response.json({ error: 'Blocklist name is required' }, { status: 400 });

  const nowUnix = Math.floor(Date.now() / 1000);
  const existing = await db.listBlocklists(env.DB);
  let id = slugify(name, 'list');
  if (existing.some((b) => b.id === id)) {
    id = `${id}-${crypto.randomUUID().slice(0, 4)}`;
  }

  const bl: Blocklist = {
    id,
    name,
    description: String(body.description || ''),
    domains: Array.isArray(body.domains) ? body.domains.map(String).map(normalizeDomain).filter(Boolean) : [],
    url_patterns: Array.isArray(body.url_patterns) ? body.url_patterns.map(String).filter(Boolean) : [],
    ios_bundle_ids: Array.isArray(body.ios_bundle_ids) ? body.ios_bundle_ids.map(String).filter(Boolean) : [],
    android_packages: Array.isArray(body.android_packages)
      ? Array.from(new Set(body.android_packages.map(String).map(normalizeAndroidPackage).filter(Boolean))).sort()
      : [],
    santa_rules: Array.isArray(body.santa_rules) ? (body.santa_rules as SantaRuleSpec[]) : [],
    created_at: nowUnix,
    updated_at: nowUnix,
  };
  await db.upsertBlocklist(env.DB, bl);
  await db.recordEvent(env.DB, 'blocklist', 'owner', `Created blocklist '${bl.name}'`);
  return Response.json({ ok: true, blocklist: bl });
}

async function handleUpdateBlocklist(
  request: Request,
  env: Env,
  host: string,
  id: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);
  const existing = blocklists.find((b) => b.id === id);
  if (!existing) return Response.json({ error: 'Blocklist not found' }, { status: 404 });

  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  const isLocked = eff.locked_blocklist_ids.includes(id);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const nextDomains = Array.isArray(body.domains)
    ? body.domains.map(String).map(normalizeDomain).filter(Boolean)
    : existing.domains;
  const nextUrls = Array.isArray(body.url_patterns)
    ? body.url_patterns.map(String).map((s) => s.trim()).filter(Boolean)
    : existing.url_patterns;
  const nextIos = Array.isArray(body.ios_bundle_ids)
    ? body.ios_bundle_ids.map(String).map((s) => s.trim()).filter(Boolean)
    : existing.ios_bundle_ids;
  const nextAndroid = Array.isArray(body.android_packages)
    ? body.android_packages.map(String).map(normalizeAndroidPackage).filter(Boolean)
    : existing.android_packages;
  const nextSanta = Array.isArray(body.santa_rules)
    ? (body.santa_rules as SantaRuleSpec[])
    : existing.santa_rules;

  const check = verifyBlocklistEditAllowed(
    existing,
    {
      domains: nextDomains,
      url_patterns: nextUrls,
      ios_bundle_ids: nextIos,
      android_packages: nextAndroid,
      santa_rules: nextSanta,
    },
    isLocked,
    settings.append_only_mode,
  );
  if (!check.ok) {
    return Response.json({ error: check.reason }, { status: check.status });
  }

  const updated: Blocklist = {
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() || existing.name : existing.name,
    description: body.description !== undefined ? String(body.description) : existing.description,
    domains: nextDomains,
    url_patterns: nextUrls,
    ios_bundle_ids: nextIos,
    android_packages: nextAndroid,
    santa_rules: nextSanta,
    updated_at: Math.floor(Date.now() / 1000),
  };

  await db.upsertBlocklist(env.DB, updated);
  await db.recordEvent(
    env.DB,
    'blocklist',
    'owner',
    `Updated '${updated.name}' (${updated.domains.length} sites, ${updated.ios_bundle_ids.length} iOS apps, ${updated.android_packages.length} Android apps, ${updated.santa_rules.length} Mac apps)`,
  );
  const rec = await reconcileAllDevices(env, host, false);
  const nextBlocklists = await db.listBlocklists(env.DB);
  const nextEff = await evaluatePolicy(new Date(), settings, nextBlocklists, sessions, host);
  await syncCloudflareGateway(env, nextEff).catch(() => false);
  return Response.json({ ok: true, blocklist: updated, reconciled: rec });
}

async function handleDeleteBlocklist(
  request: Request,
  env: Env,
  host: string,
  id: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, blocklists, sessions] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
  ]);
  const existing = blocklists.find((b) => b.id === id);
  if (!existing) return Response.json({ error: 'Blocklist not found' }, { status: 404 });
  if (settings.append_only_mode) {
    return Response.json({ error: 'Append-only mode is active; deleting blocklists is disabled.' }, { status: 403 });
  }
  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  if (eff.locked_blocklist_ids.includes(id)) {
    return Response.json(
      { error: 'Cannot delete a blocklist while an active locked session is enforcing it.' },
      { status: 423 },
    );
  }

  await db.deleteBlocklist(env.DB, id);
  await db.recordEvent(env.DB, 'blocklist', 'owner', `Deleted blocklist '${existing.name}'`);
  await reconcileAllDevices(env, host, false);
  return Response.json({ ok: true });
}

async function handleUpdateSettings(request: Request, env: Env, host: string): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const current = await db.loadSettings(env.DB);
  const patch = (await request.json().catch(() => ({}))) as Partial<AppSettings>;
  if (current.append_only_mode) {
    if (patch.append_only_mode === false) {
      return Response.json({ error: 'Append-only mode cannot be disabled via API.' }, { status: 403 });
    }
    if (current.adult_shield_enabled && patch.adult_shield_enabled === false) {
      return Response.json({ error: 'Adult Shield cannot be disabled in append-only mode.' }, { status: 403 });
    }
  }

  const saved = await db.saveSettingsPatch(env.DB, patch);
  await db.recordEvent(env.DB, 'settings', 'owner', 'Updated No Escape settings');
  const rec = await reconcileAllDevices(env, host, false);
  return Response.json({ ok: true, settings: saved, reconciled: rec });
}

async function handleEnrollDevice(request: Request, env: Env, host: string): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const rawName = String(body.device_name || body.name || '').trim();
  const deviceName = slugify(rawName || 'device', 'device');
  const platform = String(body.platform || 'macOS').trim();
  const settings = await db.loadSettings(env.DB);

  if (platform.toLowerCase() === 'android') {
    const udid = `android-${deviceName}-${crypto.randomUUID().slice(0, 6)}`;
    const deviceToken = generateAndroidDeviceToken();
    const initialPackages = Array.isArray(body.android_packages)
      ? Array.from(new Set(body.android_packages.map(String).map(normalizeAndroidPackage).filter(Boolean))).sort()
      : [];
    const initialRestrictions =
      body.restrictions && typeof body.restrictions === 'object' && !Array.isArray(body.restrictions)
        ? (body.restrictions as Partial<AndroidRestrictions>)
        : undefined;
    const meta: AndroidDeviceMeta = {
      device_owner_active: false,
      hidden_packages_count: 0,
      ...(initialPackages.length ? { android_packages: initialPackages } : {}),
      ...(initialRestrictions ? { restrictions: initialRestrictions } : {}),
    };
    await db.upsertAndroidDevice(env.DB, udid, rawName || deviceName, deviceToken, meta);
    await db.recordEvent(env.DB, 'enroll', udid, `Registered Android Device Owner '${rawName || deviceName}'`);
    const saved = await db.getDevice(env.DB, udid);
    const devRecord: DeviceRecord = saved || {
      udid,
      name: rawName || deviceName,
      platform: 'android',
      topic: '',
      token_hex: deviceToken,
      push_magic: '',
      last_seen: Math.floor(Date.now() / 1000),
      last_policy_hash: '',
      last_base_hash: '',
      installed_apps_json: '[]',
      android_meta_json: JSON.stringify(meta),
    };
    return Response.json({
      ok: true,
      device: toSafeDevice(devRecord),
      device_token: deviceToken,
      provisioning_qr: buildAndroidProvisioningQr(devRecord, settings, host),
      provisioning_qr_url: `/api/android/provisioning-qr/${encodeURIComponent(udid)}`,
      setup_script_url: `/api/android/setup-script/${encodeURIComponent(udid)}`,
      doh_url: `https://${host}/dns-query/${encodeURIComponent(udid)}`,
      private_dns_host: resolvePrivateDnsHost(settings),
    });
  }

  if (platform.toLowerCase() === 'windows') {
    const ps1 = profiles.buildWindowsScript(settings, host, settings.anti_bypass_url_patterns);
    await db.recordEvent(env.DB, 'enroll', 'owner', `Generated Windows script for '${deviceName}'`);
    return new Response(ps1, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'content-disposition': `attachment; filename="no-escape-windows-lockdown-${deviceName}.ps1"`,
      },
    });
  }

  const topic = env.APNS_TOPIC?.trim();
  const caCert = env.MDM_CA_CERT?.trim();
  const caKey = env.MDM_CA_KEY?.trim();
  if (!caCert || !caKey || !topic) {
    const missing: string[] = [];
    if (!caCert) missing.push('MDM_CA_CERT');
    if (!caKey) missing.push('MDM_CA_KEY');
    if (!topic) missing.push('APNS_TOPIC');
    return Response.json(
      {
        error: `Apple MDM is not configured yet (missing ${missing.join(', ')}). Run ./scripts/setup.sh --add-mdm to enable iPhone, iPad, and Mac MDM enrollment.`,
        code: 'APPLE_MDM_NOT_CONFIGURED',
        missing,
        next_step: './scripts/setup.sh --add-mdm',
      },
      { status: 400 },
    );
  }

  const label =
    platform.toLowerCase() === 'macos' && !deviceName.includes('mac')
      ? `mac-${deviceName}`
      : deviceName;
  const p12 = await generateDeviceP12(caCert, caKey, label, 'no-escape-enroll');
  const xml = profiles.buildMdmEnrollmentProfile(host, topic, p12, 'no-escape-enroll', label);
  await db.recordEvent(env.DB, 'enroll', 'owner', `Generated ${platform} enrollment profile for '${label}'`);
  return new Response(xml, {
    status: 200,
    headers: {
      'content-type': 'application/x-apple-aspen-config',
      'content-disposition': `attachment; filename="no-escape-mdm-enroll-${label}.mobileconfig"`,
    },
  });
}

async function handleUpdateDevice(
  request: Request,
  env: Env,
  deviceId: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, sessions, dev] = await Promise.all([
    db.loadSettings(env.DB),
    db.listSessions(env.DB),
    db.getDevice(env.DB, deviceId),
  ]);
  if (!dev) return Response.json({ error: 'Device not found' }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const isLocked = hasActiveLockedSessionForDevice(new Date(), settings, sessions, dev.udid, dev.platform);

  if (dev.platform.toLowerCase() === 'android') {
    const existingMeta = parseAndroidMeta(dev.android_meta_json);
    const nextPackages = Array.isArray(body.android_packages)
      ? Array.from(new Set(body.android_packages.map(String).map(normalizeAndroidPackage).filter(Boolean))).sort()
      : existingMeta.android_packages;
    const nextRestrictions =
      body.restrictions && typeof body.restrictions === 'object' && !Array.isArray(body.restrictions)
        ? { ...(existingMeta.restrictions || {}), ...(body.restrictions as Partial<AndroidRestrictions>) }
        : existingMeta.restrictions;
    const nextMeta: AndroidDeviceMeta = {
      ...existingMeta,
      ...(nextPackages !== undefined ? { android_packages: nextPackages } : {}),
      ...(nextRestrictions !== undefined ? { restrictions: nextRestrictions } : {}),
      ...(typeof body.poll_interval_seconds === 'number' && Number.isFinite(body.poll_interval_seconds)
        ? { poll_interval_seconds: Math.max(15, Math.min(3600, Math.round(body.poll_interval_seconds))) }
        : {}),
    };

    const check = verifyAndroidDeviceEditAllowed(
      existingMeta,
      nextMeta,
      isLocked,
      settings.append_only_mode,
    );
    if (!check.ok) {
      return Response.json({ error: check.reason }, { status: check.status });
    }
    await db.updateAndroidDeviceMeta(env.DB, dev.udid, nextMeta);
  }

  if (typeof body.name === 'string' && body.name.trim()) {
    await db.updateDeviceName(env.DB, dev.udid, body.name.trim());
  }

  const updated = await db.getDevice(env.DB, dev.udid);
  await db.recordEvent(env.DB, 'device', dev.udid, `Updated device '${updated?.name || dev.udid}'`);
  return Response.json({ ok: true, device: updated ? toSafeDevice(updated) : toSafeDevice(dev) });
}

async function handleDeleteDevice(
  request: Request,
  env: Env,
  deviceId: string,
): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const [settings, sessions, dev] = await Promise.all([
    db.loadSettings(env.DB),
    db.listSessions(env.DB),
    db.getDevice(env.DB, deviceId),
  ]);
  if (!dev) return Response.json({ error: 'Device not found' }, { status: 404 });

  if (settings.append_only_mode) {
    return Response.json(
      { error: 'Append-only mode is active; removing devices is disabled.' },
      { status: 403 },
    );
  }

  const isLocked = hasActiveLockedSessionForDevice(new Date(), settings, sessions, dev.udid, dev.platform);
  if (isLocked) {
    return Response.json(
      { error: 'Cannot remove a device while a locked focus session is active.' },
      { status: 423 },
    );
  }

  await db.deleteDevice(env.DB, dev.udid);
  await db.recordEvent(env.DB, 'device', dev.udid, `Removed device '${dev.name || dev.udid}'`);
  return Response.json({ ok: true });
}

async function handleDiscoverApps(request: Request, env: Env, udid: string): Promise<Response> {
  const authErr = checkAuth(env, request);
  if (authErr) return authErr;

  const dev = await db.getDevice(env.DB, udid);
  if (!dev) return Response.json({ error: 'Device not found' }, { status: 404 });

  const cmdUuid = crypto.randomUUID().toUpperCase();
  await db.queueMdmCommand(
    env.DB,
    udid,
    cmdUuid,
    'InstalledApplicationList',
    profiles.buildInstalledAppsCommand(cmdUuid),
  );
  let woke = false;
  let wakeError: string | null = null;
  if (dev.token_hex && dev.push_magic) {
    try {
      await wakeDevice(env, dev.token_hex, dev.push_magic, dev.topic);
      woke = true;
      await db.recordEvent(env.DB, 'apns_wake', udid, 'Discover apps APNs wake sent');
    } catch (e) {
      wakeError = String(e);
      await db.recordEvent(env.DB, 'apns_error', udid, wakeError);
    }
  }
  return Response.json({ ok: true, queued: cmdUuid, woke, wake_error: wakeError });
}

function apiCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '*';
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'Authorization, X-No-Escape-Token, X-Fortress-Token, Content-Type',
    'access-control-expose-headers': 'Content-Disposition',
    vary: 'Origin',
  };
}

function withApiCors(req: Request, res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(apiCorsHeaders(req))) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const host = url.host;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS' && path.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: apiCorsHeaders(request) });
    }

    // 1. Dashboard UI
    if (method === 'GET' && (path === '/' || path === '/index.html')) {
      return new Response(DASHBOARD_HTML, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }

    // Ensure D1 schema exists on first cold-start request (cached per isolate)
    if (env.DB) {
      await db.ensureSchema(env.DB);
    }

    // 2. Encrypted DoH DNS (RFC 8484)
    if (path === '/dns-query' || path.startsWith('/dns-query/')) {
      const device = path.startsWith('/dns-query/') ? path.slice('/dns-query/'.length) || 'default' : 'default';
      let wire: Uint8Array;
      if (method === 'GET') {
        const b64 = url.searchParams.get('dns');
        if (!b64) return new Response('missing ?dns= parameter', { status: 400 });
        try {
          wire = decodeBase64Url(b64);
        } catch {
          return new Response('invalid base64url dns query', { status: 400 });
        }
      } else if (method === 'POST') {
        wire = new Uint8Array(await request.arrayBuffer());
      } else {
        return new Response('method not allowed', { status: 405 });
      }
      const [settings, blocklists, sessions] = await Promise.all([
        db.loadSettings(env.DB),
        db.listBlocklists(env.DB),
        db.listSessions(env.DB),
      ]);
      const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
      return handleDohWire(wire, device, settings, eff, (domain) => {
        ctx.waitUntil(db.recordEvent(env.DB, 'dns_block', device, domain).catch(() => {}));
      });
    }

    // 3. Apple MDM Protocol
    if (method === 'PUT' && path === '/mdm/checkin') {
      return handleMdmCheckin(request, env, host);
    }
    if (method === 'PUT' && path === '/mdm/connect') {
      return handleMdmConnect(request, env);
    }

    // 4. North Pole Security Santa Sync
    const santaMatch = /^\/santa\/(preflight|eventupload|ruledownload|postflight)\/([^/]+)$/.exec(path);
    if (method === 'POST' && santaMatch) {
      return handleSanta(request, env, host, santaMatch[1], decodeURIComponent(santaMatch[2]));
    }

    // 5. Chrome / Brave / Edge Self-Hosted ML Extension (served from R2)
    if (method === 'GET' && path === '/ext/updates.xml') {
      const settings = await db.loadSettings(env.DB);
      const extId = settings.browser_extension_id.trim();
      const ver = settings.browser_extension_version.trim() || '1.0.0';
      if (!extId) return new Response('browser extension not configured', { status: 404 });
      const xml =
        `<?xml version='1.0' encoding='UTF-8'?>\n` +
        `<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>\n` +
        `  <app appid='${extId}'>\n` +
        `    <updatecheck codebase='https://${host}/ext/no-escape-shield.crx' version='${ver}' />\n` +
        `  </app>\n` +
        `</gupdate>\n`;
      return new Response(xml, {
        status: 200,
        headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300' },
      });
    }
    if (method === 'GET' && path === '/ext/no-escape-shield.crx') {
      if (!env.ASSETS) return new Response('R2 ASSETS bucket not bound', { status: 404 });
      const obj = await env.ASSETS.get('no-escape-shield.crx');
      if (!obj) return new Response('CRX not found in R2', { status: 404 });
      return new Response(obj.body, {
        status: 200,
        headers: {
          'content-type': 'application/x-chrome-extension',
          'cache-control': 'public, max-age=300',
        },
      });
    }

    // 6. Control Plane & Android Device Owner REST API (CORS-enabled)
    if (path.startsWith('/api/')) {
      const apiRes = await (async (): Promise<Response | null> => {
        if (method === 'GET' && path === '/api/status') {
          return handleStatus(env, host);
        }

        // Android Device Owner DPC endpoints (device bearer auth)
        if (method === 'GET' && path === '/api/android/policy') {
          return handleAndroidPolicy(request, env, host);
        }
        if (method === 'POST' && path === '/api/android/checkin') {
          return handleAndroidCheckin(request, env);
        }
        // Android Enterprise provisioning endpoints (dashboard admin auth)
        const androidQrMatch = /^\/api\/android\/provisioning-qr\/([^/]+)$/.exec(path);
        if (androidQrMatch && method === 'GET') {
          const authErr = checkAuth(env, request);
          if (authErr) return authErr;
          return handleAndroidProvisioningQr(env, host, decodeURIComponent(androidQrMatch[1]));
        }
        const androidScriptMatch = /^\/api\/android\/setup-script\/([^/]+)$/.exec(path);
        if (androidScriptMatch && method === 'GET') {
          const authErr = checkAuth(env, request);
          if (authErr) return authErr;
          return handleAndroidSetupScript(env, host, decodeURIComponent(androidScriptMatch[1]));
        }

        if (method === 'POST' && path === '/api/sessions') {
          return handleCreateSession(request, env, host);
        }
        const sessMatch = /^\/api\/sessions\/([^/]+)$/.exec(path);
        if (sessMatch && method === 'PUT') {
          return handleUpdateSession(request, env, host, decodeURIComponent(sessMatch[1]));
        }
        if (sessMatch && method === 'DELETE') {
          return handleDeleteSession(request, env, host, decodeURIComponent(sessMatch[1]));
        }
        if (method === 'POST' && path === '/api/blocklists') {
          return handleCreateBlocklist(request, env);
        }
        const blMatch = /^\/api\/blocklists\/([^/]+)$/.exec(path);
        if (blMatch && method === 'PUT') {
          return handleUpdateBlocklist(request, env, host, decodeURIComponent(blMatch[1]));
        }
        if (blMatch && method === 'DELETE') {
          return handleDeleteBlocklist(request, env, host, decodeURIComponent(blMatch[1]));
        }
        if (method === 'PUT' && path === '/api/settings') {
          return handleUpdateSettings(request, env, host);
        }
        if (method === 'POST' && (path === '/api/devices/enroll' || path === '/api/enroll/device')) {
          return handleEnrollDevice(request, env, host);
        }
        const devMatch = /^\/api\/devices\/([^/]+)$/.exec(path);
        if (devMatch && method === 'PUT') {
          return handleUpdateDevice(request, env, decodeURIComponent(devMatch[1]));
        }
        if (devMatch && method === 'DELETE') {
          return handleDeleteDevice(request, env, decodeURIComponent(devMatch[1]));
        }
        const discMatch = /^\/api\/devices\/([^/]+)\/discover$/.exec(path);
        if (discMatch && method === 'POST') {
          return handleDiscoverApps(request, env, decodeURIComponent(discMatch[1]));
        }
        if (method === 'POST' && path === '/api/apps/install') {
          const authErr = checkAuth(env, request);
          if (authErr) return authErr;
          const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
          try {
            const res = await pushManagedAppUpdate(env, {
              manifest_url: String(body.manifest_url || ''),
              bundle_id: typeof body.bundle_id === 'string' ? body.bundle_id : undefined,
              managed_config:
                body.managed_config && typeof body.managed_config === 'object' && !Array.isArray(body.managed_config)
                  ? (body.managed_config as Record<string, string>)
                  : undefined,
              udids: Array.isArray(body.udids) ? body.udids.map(String).filter(Boolean) : undefined,
              platforms: Array.isArray(body.platforms) ? body.platforms.map(String).filter(Boolean) : undefined,
              build: typeof body.build === 'number' ? body.build : undefined,
            });
            return Response.json({ ok: true, ...res });
          } catch (e) {
            return Response.json({ error: String(e) }, { status: 400 });
          }
        }
        if (method === 'POST' && path === '/api/reconcile') {
          const authErr = checkAuth(env, request);
          if (authErr) return authErr;
          const force = url.searchParams.get('force') === '1';
          const rec = await reconcileAllDevices(env, host, force);
          const feedsUpdated = await reconcileManagedAppFeeds(env, force);
          return Response.json({ ok: true, ...rec, feeds_updated: feedsUpdated });
        }
        return null;
      })();
      if (apiRes) return withApiCors(request, apiRes);
    }

    return new Response('Not found', { status: 404 });
  },

  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    if (env.DB) {
      await db.ensureSchema(env.DB);
    }
    const settings = await db.loadSettings(env.DB);
    const host = settings.server_hostname || '';
    const [blocklists, sessions] = await Promise.all([
      db.listBlocklists(env.DB),
      db.listSessions(env.DB),
    ]);
    const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
    await syncCloudflareGateway(env, eff).catch(() => false);
    await reconcileAllDevices(env, host, false);
    await reconcileManagedAppFeeds(env, false);
  },
};
