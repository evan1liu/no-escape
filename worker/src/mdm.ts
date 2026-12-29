import { verifyMdmSignature } from './crypto.ts';
import * as db from './db.ts';
import { parsePlistXml, u8ToHex, type PlistValue } from './plist.ts';
import { evaluatePolicy } from './policy.ts';
import * as profiles from './profiles.ts';
import type { AppSettings, DeviceRecord, EffectiveState, Env } from './types.ts';

function uuidUpper(): string {
  return crypto.randomUUID().toUpperCase();
}

function asDict(val: PlistValue | undefined): Record<string, PlistValue> | null {
  if (!val || typeof val !== 'object' || Array.isArray(val) || val instanceof Uint8Array || val instanceof Date) {
    return null;
  }
  return val as Record<string, PlistValue>;
}

function inferPlatform(product: string, name: string): string {
  const p = `${product} ${name}`.toLowerCase();
  if (p.includes('mac')) return 'macOS';
  if (p.includes('ipad')) return 'iPadOS';
  return 'iOS';
}

export async function wakeDevice(
  env: Env,
  tokenHex: string,
  pushMagic: string,
  topicOverride: string,
): Promise<void> {
  if (!env.APNS_CERT) {
    throw new Error('APNS_CERT mTLS binding not configured');
  }
  if (!tokenHex || !pushMagic) {
    throw new Error('missing APNs token or PushMagic');
  }
  const topic = topicOverride || env.APNS_TOPIC || '';
  if (!topic) throw new Error('missing APNs topic');

  const r = await env.APNS_CERT.fetch(`https://api.push.apple.com/3/device/${tokenHex}`, {
    method: 'POST',
    headers: {
      'apns-topic': topic,
      'apns-push-type': 'mdm',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ mdm: pushMagic }),
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`APNs rejected push (${r.status}): ${txt}`);
  }
}

async function enqueueLegacyProfileRemoval(
  env: Env,
  udid: string,
  currentProfileId: string,
): Promise<void> {
  const legacyId = profiles.getLegacyProfileId(currentProfileId);
  if (!legacyId) return;
  const legacyUuid = uuidUpper();
  await db.queueMdmCommand(
    env.DB,
    udid,
    legacyUuid,
    `RemoveProfile:Legacy:${legacyId}`,
    profiles.buildRemoveProfileCommand(legacyUuid, legacyId),
  );
}

async function enqueueInitialEnrollmentCommands(
  env: Env,
  settings: AppSettings,
  dev: DeviceRecord,
  eff: EffectiveState,
  host: string,
): Promise<void> {
  const id1 = uuidUpper();
  await db.queueMdmCommand(env.DB, dev.udid, id1, 'DeviceInformation', profiles.buildDeviceInfoCommand(id1));

  const id2 = uuidUpper();
  await db.queueMdmCommand(
    env.DB,
    dev.udid,
    id2,
    'InstalledApplicationList',
    profiles.buildInstalledAppsCommand(id2),
  );

  const baseHash = await profiles.baseProfileHash(settings, host, dev.platform);

  if (dev.platform === 'macOS') {
    const id3 = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      id3,
      'InstallProfile:macOSBase',
      profiles.buildInstallProfileCommand(id3, profiles.buildMacosBaseProfile(settings, host)),
    );
    const id4 = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      id4,
      'InstallProfile:macOSBrowsers',
      profiles.buildInstallProfileCommand(id4, profiles.buildMacosBrowserProfile(settings, eff, host)),
    );
    if (settings.adult_shield_enabled && settings.adult_safari_filter) {
      const id5 = uuidUpper();
      await db.queueMdmCommand(
        env.DB,
        dev.udid,
        id5,
        'InstallProfile:macOSSafari',
        profiles.buildInstallProfileCommand(id5, profiles.buildMacosSafariFilterProfile(settings)),
      );
    }
    await db.updateDeviceHashes(env.DB, dev.udid, eff.overall_policy_hash, baseHash);
  } else {
    const tag = dev.platform === 'iPadOS' ? 'ipad' : 'iphone';
    const id3 = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      id3,
      'InstallProfile:iOSBase',
      profiles.buildInstallProfileCommand(id3, profiles.buildIosBaseProfile(settings, host, tag)),
    );
    if (settings.hive_loopback_vpn_enabled) {
      const idHive = uuidUpper();
      await db.queueMdmCommand(
        env.DB,
        dev.udid,
        idHive,
        'InstallProfile:iOSHiveVpn',
        profiles.buildInstallProfileCommand(idHive, profiles.buildIosHiveLoopbackVpnProfile()),
      );
    }
    if (settings.adult_shield_enabled) {
      const idAdult = uuidUpper();
      await db.queueMdmCommand(
        env.DB,
        dev.udid,
        idAdult,
        'InstallProfile:iOSAdult',
        profiles.buildInstallProfileCommand(idAdult, profiles.buildIosAdultFilterProfile(settings)),
      );
    }
    const id4 = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      id4,
      'InstallProfile:iOSApps',
      profiles.buildInstallProfileCommand(id4, profiles.buildIosAppBlockProfile(eff.blocked_ios_bundle_ids)),
    );
    await db.updateDeviceHashes(env.DB, dev.udid, eff.ios_policy_hash, baseHash);
  }
}

export async function handleMdmCheckin(request: Request, env: Env, host: string): Promise<Response> {
  if (!env.MDM_CA_CERT?.trim()) {
    return Response.json(
      {
        error:
          'Apple MDM is not configured yet (missing MDM_CA_CERT). Run ./scripts/setup.sh --add-mdm to enable Apple MDM.',
        code: 'APPLE_MDM_NOT_CONFIGURED',
        next_step: './scripts/setup.sh --add-mdm',
      },
      { status: 400 },
    );
  }
  const raw = new Uint8Array(await request.arrayBuffer());
  try {
    await verifyMdmSignature(env.MDM_CA_CERT, request.headers, raw);
  } catch (e) {
    return new Response(`invalid Mdm-Signature: ${String(e)}`, { status: 401 });
  }

  let parsed: PlistValue;
  try {
    parsed = parsePlistXml(new TextDecoder().decode(raw));
  } catch {
    return new Response('invalid plist', { status: 400 });
  }
  const dict = asDict(parsed);
  if (!dict) return new Response('expected plist dict', { status: 400 });

  const msgType = typeof dict.MessageType === 'string' ? dict.MessageType : '';
  const udid = typeof dict.UDID === 'string' ? dict.UDID : '';
  const topic = typeof dict.Topic === 'string' ? dict.Topic : '';
  if (!udid) return new Response('missing UDID', { status: 400 });

  if (msgType === 'Authenticate') {
    const name = typeof dict.DeviceName === 'string' ? dict.DeviceName : '';
    const product = typeof dict.ProductName === 'string' ? dict.ProductName : '';
    const platform = inferPlatform(product, name);
    await db.upsertDeviceAuthenticate(env.DB, udid, name, platform, topic);
    await db.recordEvent(env.DB, 'mdm_checkin', udid, `Authenticate (${name}, ${platform})`);
  } else if (msgType === 'TokenUpdate') {
    const pushMagic = typeof dict.PushMagic === 'string' ? dict.PushMagic : '';
    const tokenHex = dict.Token instanceof Uint8Array ? u8ToHex(dict.Token) : '';
    await db.upsertDeviceToken(env.DB, udid, topic, tokenHex, pushMagic);
    await db.recordEvent(env.DB, 'mdm_checkin', udid, 'TokenUpdate (push token registered)');

    const dev = await db.getDevice(env.DB, udid);
    if (dev) {
      if (!dev.last_policy_hash) {
        const [settings, blocklists, sessions] = await Promise.all([
          db.loadSettings(env.DB),
          db.listBlocklists(env.DB),
          db.listSessions(env.DB),
        ]);
        const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
        await enqueueInitialEnrollmentCommands(env, settings, dev, eff, host);
      }
      if (dev.token_hex && dev.push_magic) {
        try {
          await wakeDevice(env, dev.token_hex, dev.push_magic, dev.topic);
          await db.recordEvent(env.DB, 'apns_wake', dev.udid, 'Initial enrollment APNs wake sent');
        } catch (e) {
          await db.recordEvent(env.DB, 'apns_error', dev.udid, `Initial wake failed: ${String(e)}`);
        }
      }
    }
  } else if (msgType === 'CheckOut') {
    await db.recordEvent(env.DB, 'mdm_checkout', udid, 'Device sent CheckOut (unenrolled)');
  }

  const emptyPlist =
    '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict/></plist>';
  return new Response(emptyPlist, {
    status: 200,
    headers: { 'content-type': 'application/x-apple-aspen-mdm' },
  });
}

export async function handleMdmConnect(request: Request, env: Env): Promise<Response> {
  if (!env.MDM_CA_CERT?.trim()) {
    return Response.json(
      {
        error:
          'Apple MDM is not configured yet (missing MDM_CA_CERT). Run ./scripts/setup.sh --add-mdm to enable Apple MDM.',
        code: 'APPLE_MDM_NOT_CONFIGURED',
        next_step: './scripts/setup.sh --add-mdm',
      },
      { status: 400 },
    );
  }
  const raw = new Uint8Array(await request.arrayBuffer());
  try {
    await verifyMdmSignature(env.MDM_CA_CERT, request.headers, raw);
  } catch (e) {
    return new Response(`invalid Mdm-Signature: ${String(e)}`, { status: 401 });
  }

  const rawXml = new TextDecoder().decode(raw);
  let parsed: PlistValue;
  try {
    parsed = parsePlistXml(rawXml);
  } catch {
    return new Response('invalid plist', { status: 400 });
  }
  const dict = asDict(parsed);
  if (!dict) return new Response('expected plist dict', { status: 400 });

  const udid = typeof dict.UDID === 'string' ? dict.UDID : '';
  const status = typeof dict.Status === 'string' ? dict.Status : 'Idle';
  const cmdUuid = typeof dict.CommandUUID === 'string' ? dict.CommandUUID : '';
  if (!udid) return new Response('missing UDID', { status: 400 });

  await db.upsertDeviceAuthenticate(env.DB, udid, '', '', '');

  if (cmdUuid) {
    if (status === 'NotNow') {
      await db.requeueNotNowCommand(env.DB, cmdUuid, rawXml);
    } else {
      await db.ackMdmCommand(env.DB, cmdUuid, status, rawXml);
    }
    await db.recordEvent(env.DB, 'mdm_ack', udid, `${cmdUuid} -> ${status}`);

    const qresp = asDict(dict.QueryResponses);
    if (qresp) {
      const name = typeof qresp.DeviceName === 'string' ? qresp.DeviceName : '';
      const product = typeof qresp.ProductName === 'string' ? qresp.ProductName : '';
      await db.upsertDeviceAuthenticate(env.DB, udid, name, inferPlatform(product, name), '');
    }

    if (Array.isArray(dict.InstalledApplicationList)) {
      const apps: Array<{ identifier: string; name: string }> = [];
      for (const item of dict.InstalledApplicationList) {
        const ad = asDict(item);
        if (!ad) continue;
        const identifier = typeof ad.Identifier === 'string' ? ad.Identifier : '';
        const name = typeof ad.Name === 'string' ? ad.Name : '';
        if (identifier) apps.push({ identifier, name });
      }
      apps.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      await db.updateDeviceInstalledApps(env.DB, udid, JSON.stringify(apps));
    }

    if (Array.isArray(dict.ProfileList)) {
      const legacyToRemove = new Set<string>();
      for (const item of dict.ProfileList) {
        const pd = asDict(item);
        if (!pd) continue;
        const identifier = typeof pd.PayloadIdentifier === 'string' ? pd.PayloadIdentifier.trim() : '';
        if (identifier && profiles.isLegacyManagedProfileId(identifier)) {
          legacyToRemove.add(identifier);
        }
      }
      for (const legacyId of legacyToRemove) {
        const legacyUuid = uuidUpper();
        await db.queueMdmCommand(
          env.DB,
          udid,
          legacyUuid,
          `RemoveProfile:Legacy:${legacyId}`,
          profiles.buildRemoveProfileCommand(legacyUuid, legacyId),
        );
      }
      if (legacyToRemove.size > 0) {
        await db.recordEvent(
          env.DB,
          'mdm_legacy_cleanup',
          udid,
          `Queued RemoveProfile for legacy profiles: ${Array.from(legacyToRemove).join(', ')}`,
        );
      }
    }
  }

  if (status === 'NotNow') {
    return new Response('', { status: 200 });
  }

  const next = await db.popNextMdmCommand(env.DB, udid);
  if (!next) {
    return new Response('', { status: 200 });
  }

  return new Response(next.payload_plist, {
    status: 200,
    headers: { 'content-type': 'application/x-apple-aspen-mdm' },
  });
}

export async function reconcileAllDevices(
  env: Env,
  host: string,
  force = false,
): Promise<{ devices_checked: number; pushed: number; errors: string[] }> {
  const [settings, blocklists, sessions, devices] = await Promise.all([
    db.loadSettings(env.DB),
    db.listBlocklists(env.DB),
    db.listSessions(env.DB),
    db.listDevices(env.DB),
  ]);
  const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
  let pushed = 0;
  const errors: string[] = [];

  for (const dev of devices) {
    const plat = dev.platform.toLowerCase();
    if (plat !== 'macos' && plat !== 'ios' && plat !== 'ipados') continue;
    const targetBaseHash = await profiles.baseProfileHash(settings, host, dev.platform);
    const targetHash = dev.platform === 'macOS' ? eff.overall_policy_hash : eff.ios_policy_hash;
    const baseChanged = dev.last_base_hash !== targetBaseHash;
    const shieldSyncNeeded = force || baseChanged;
    const hashChanged = force || dev.last_policy_hash !== targetHash;

    if (shieldSyncNeeded) {
      if (dev.platform === 'macOS') {
        const cmdUuid = uuidUpper();
        if (settings.adult_shield_enabled && settings.adult_safari_filter) {
          const xml = profiles.buildMacosSafariFilterProfile(settings);
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'InstallProfile:macOSSafari',
            profiles.buildInstallProfileCommand(cmdUuid, xml),
          );
        } else {
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'RemoveProfile:macOSSafari',
            profiles.buildRemoveProfileCommand(cmdUuid, profiles.MACOS_SAFARI_PROFILE_ID),
          );
        }
        await enqueueLegacyProfileRemoval(env, dev.udid, profiles.MACOS_SAFARI_PROFILE_ID);
      } else {
        const cmdUuid = uuidUpper();
        if (settings.adult_shield_enabled) {
          const xml = profiles.buildIosAdultFilterProfile(settings);
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'InstallProfile:iOSAdult',
            profiles.buildInstallProfileCommand(cmdUuid, xml),
          );
        } else {
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'RemoveProfile:iOSAdult',
            profiles.buildRemoveProfileCommand(cmdUuid, profiles.IOS_ADULT_PROFILE_ID),
          );
        }
        await enqueueLegacyProfileRemoval(env, dev.udid, profiles.IOS_ADULT_PROFILE_ID);
        if (baseChanged) {
          const vpnUuid = uuidUpper();
          if (settings.hive_loopback_vpn_enabled) {
            await db.queueMdmCommand(
              env.DB,
              dev.udid,
              vpnUuid,
              'InstallProfile:iOSHiveVpn',
              profiles.buildInstallProfileCommand(vpnUuid, profiles.buildIosHiveLoopbackVpnProfile()),
            );
          } else {
            await db.queueMdmCommand(
              env.DB,
              dev.udid,
              vpnUuid,
              'RemoveProfile:iOSHiveVpn',
              profiles.buildRemoveProfileCommand(vpnUuid, profiles.IOS_HIVE_VPN_PROFILE_ID),
            );
          }
        }
      }
      if (baseChanged) {
        await db.updateDeviceHashes(env.DB, dev.udid, undefined, targetBaseHash);
        await db.recordEvent(env.DB, 'mdm_reconcile', dev.udid, `Queued base shield update (${targetBaseHash})`);
      }
    }

    if (hashChanged) {
      const cmdUuid = uuidUpper();
      if (dev.platform === 'macOS') {
        if (eff.blocked_url_patterns.length === 0 && !settings.adult_shield_enabled) {
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'RemoveProfile:macOSBrowsers',
            profiles.buildRemoveProfileCommand(cmdUuid, profiles.MACOS_BROWSER_PROFILE_ID),
          );
        } else {
          const xml = profiles.buildMacosBrowserProfile(settings, eff, host);
          await db.queueMdmCommand(
            env.DB,
            dev.udid,
            cmdUuid,
            'InstallProfile:macOSBrowsers',
            profiles.buildInstallProfileCommand(cmdUuid, xml),
          );
        }
        await enqueueLegacyProfileRemoval(env, dev.udid, profiles.MACOS_BROWSER_PROFILE_ID);
      } else if (eff.blocked_ios_bundle_ids.length === 0) {
        await db.queueMdmCommand(
          env.DB,
          dev.udid,
          cmdUuid,
          'RemoveProfile:iOSApps',
          profiles.buildRemoveProfileCommand(cmdUuid, profiles.IOS_APPS_PROFILE_ID),
        );
        await enqueueLegacyProfileRemoval(env, dev.udid, profiles.IOS_APPS_PROFILE_ID);
      } else {
        const xml = profiles.buildIosAppBlockProfile(eff.blocked_ios_bundle_ids);
        await db.queueMdmCommand(
          env.DB,
          dev.udid,
          cmdUuid,
          'InstallProfile:iOSApps',
          profiles.buildInstallProfileCommand(cmdUuid, xml),
        );
        await enqueueLegacyProfileRemoval(env, dev.udid, profiles.IOS_APPS_PROFILE_ID);
      }
      await db.updateDeviceHashes(env.DB, dev.udid, targetHash, undefined);
      await db.recordEvent(env.DB, 'mdm_reconcile', dev.udid, `Queued policy update (${targetHash})`);
    }

    const queued = await db.countQueuedMdmCommands(env.DB, dev.udid);
    if (!baseChanged && !hashChanged && queued === 0) continue;

    if (dev.token_hex && dev.push_magic) {
      try {
        await wakeDevice(env, dev.token_hex, dev.push_magic, dev.topic);
        await db.recordEvent(env.DB, 'apns_wake', dev.udid, 'APNs wake sent');
        pushed++;
      } catch (e) {
        const msg = `${dev.name || dev.udid}: ${String(e)}`;
        errors.push(msg);
        await db.recordEvent(env.DB, 'apns_error', dev.udid, msg);
      }
    }
  }

  return { devices_checked: devices.length, pushed, errors };
}

export interface PushManagedAppOptions {
  manifest_url: string;
  bundle_id?: string;
  managed_config?: Record<string, string>;
  udids?: string[];
  platforms?: string[];
  build?: number;
}

export async function pushManagedAppUpdate(
  env: Env,
  opts: PushManagedAppOptions,
): Promise<{ devices_queued: number; pushed: number; errors: string[] }> {
  const manifestUrl = String(opts.manifest_url || '').trim();
  if (!manifestUrl.startsWith('https://')) {
    throw new Error('manifest_url must be an https:// URL');
  }
  const platforms = new Set((opts.platforms?.length ? opts.platforms : ['iOS', 'iPadOS']).map((p) => p.toLowerCase()));
  const udidFilter = opts.udids?.length ? new Set(opts.udids) : null;
  const devices = await db.listDevices(env.DB);
  let devicesQueued = 0;
  let pushed = 0;
  const errors: string[] = [];

  for (const dev of devices) {
    if (udidFilter && !udidFilter.has(dev.udid)) continue;
    if (!udidFilter && !platforms.has(dev.platform.toLowerCase())) continue;

    const label = opts.bundle_id
      ? `InstallApplication:${opts.bundle_id}${opts.build ? `@${opts.build}` : ''}`
      : 'InstallApplication';
    // Step 1: convert an existing unmanaged install to Managed (Apple MDM does not download the IPA on ChangeManagementState).
    const adoptUuid = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      adoptUuid,
      `${label}:adopt`,
      profiles.buildInstallApplicationCommand(adoptUuid, manifestUrl, true),
    );
    // Step 2: download & silently install/update the IPA from ManifestURL on the now-managed app.
    const appUuid = uuidUpper();
    await db.queueMdmCommand(
      env.DB,
      dev.udid,
      appUuid,
      label,
      profiles.buildInstallApplicationCommand(appUuid, manifestUrl, false),
    );
    if (opts.bundle_id && opts.managed_config && Object.keys(opts.managed_config).length > 0) {
      const cfgUuid = uuidUpper();
      await db.queueMdmCommand(
        env.DB,
        dev.udid,
        cfgUuid,
        `Settings:AppConfig:${opts.bundle_id}`,
        profiles.buildAppConfigCommand(cfgUuid, opts.bundle_id, opts.managed_config),
      );
    }
    devicesQueued++;
    await db.recordEvent(env.DB, 'mdm_app_push', dev.udid, `Queued ${label}`);

    if (dev.token_hex && dev.push_magic) {
      try {
        await wakeDevice(env, dev.token_hex, dev.push_magic, dev.topic);
        await db.recordEvent(env.DB, 'apns_wake', dev.udid, `APNs wake sent for ${label}`);
        pushed++;
      } catch (e) {
        const msg = `${dev.name || dev.udid}: ${String(e)}`;
        errors.push(msg);
        await db.recordEvent(env.DB, 'apns_error', dev.udid, msg);
      }
    }
  }

  return { devices_queued: devicesQueued, pushed, errors };
}

export async function reconcileManagedAppFeeds(env: Env, force = false): Promise<number> {
  const settings = await db.loadSettings(env.DB);
  const feeds = Array.isArray(settings.managed_app_feeds) ? settings.managed_app_feeds : [];
  if (feeds.length === 0) return 0;

  const now = Math.floor(Date.now() / 1000);
  if (!force && now - (settings.managed_app_feeds_checked_at || 0) < 300) return 0;

  let updatedCount = 0;
  const nextFeeds = feeds.map((f) => ({ ...f }));
  for (const feed of nextFeeds) {
    if (!feed.feed_url?.startsWith('https://') || !feed.manifest_url?.startsWith('https://')) continue;
    try {
      const res = await fetch(feed.feed_url, { headers: { 'cache-control': 'no-cache' } });
      if (!res.ok) continue;
      const body = (await res.json()) as { build?: number };
      const build = Number(body?.build || 0);
      if (build > 0 && (force || build > Number(feed.last_pushed_build || 0))) {
        const out = await pushManagedAppUpdate(env, {
          manifest_url: feed.manifest_url,
          bundle_id: feed.bundle_id,
          managed_config: feed.managed_config,
          platforms: feed.platforms,
          build,
        });
        if (out.devices_queued > 0) {
          feed.last_pushed_build = build;
          updatedCount++;
        }
      }
    } catch (e) {
      await db.recordEvent(env.DB, 'mdm_app_feed_error', feed.bundle_id || 'app', String(e));
    }
  }

  await db.saveSettingsPatch(env.DB, {
    managed_app_feeds: nextFeeds,
    managed_app_feeds_checked_at: now,
  });
  return updatedCount;
}
