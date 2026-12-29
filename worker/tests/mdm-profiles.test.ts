import assert from 'node:assert/strict';
import { resetSchemaBootstrapCache } from '../src/db.ts';
import worker from '../src/index.ts';
import { handleMdmConnect, reconcileAllDevices } from '../src/mdm.ts';
import { buildPlistXml, parsePlistXml } from '../src/plist.ts';
import { DEFAULT_SETTINGS } from '../src/policy.ts';
import {
  buildIosAdultFilterProfile,
  buildIosAppBlockProfile,
  buildIosBaseProfile,
  buildIosHiveLoopbackVpnProfile,
  buildMacosBaseProfile,
  buildMacosBrowserProfile,
  buildMacosSafariFilterProfile,
  buildMdmEnrollmentProfile,
  getLegacyProfileId,
  IOS_ADULT_PROFILE_ID,
  IOS_APPS_PROFILE_ID,
  IOS_BASE_PROFILE_ID,
  IOS_HIVE_VPN_PROFILE_ID,
  isLegacyManagedProfileId,
  LEGACY_MANAGED_PROFILE_IDS,
  MACOS_BASE_PROFILE_ID,
  MACOS_BROWSER_PROFILE_ID,
  MACOS_SAFARI_PROFILE_ID,
  MDM_ENROLL_PROFILE_ID,
} from '../src/profiles.ts';
import type { Blocklist, EffectiveState, Env, Session } from '../src/types.ts';
import { createMockD1, makeCtx, parseQueuedCmd } from './helpers.ts';

export async function runMdmProfilesTests(lockedEff: EffectiveState): Promise<void> {
  // 10. No Escape profile IDs + Legacy dev.focusfortress.* session/filter cleanup safety
  assert.equal(IOS_BASE_PROFILE_ID, 'dev.noescape.ios.base');
  assert.equal(IOS_ADULT_PROFILE_ID, 'dev.noescape.ios.adult');
  assert.equal(IOS_APPS_PROFILE_ID, 'dev.noescape.ios.apps');
  assert.equal(IOS_HIVE_VPN_PROFILE_ID, 'dev.noescape.ios.hive-loopback');
  assert.equal(MACOS_BASE_PROFILE_ID, 'dev.noescape.macos.base');
  assert.equal(MACOS_BROWSER_PROFILE_ID, 'dev.noescape.macos.browsers');
  assert.equal(MACOS_SAFARI_PROFILE_ID, 'dev.noescape.macos.safari');
  assert.equal(MDM_ENROLL_PROFILE_ID, 'dev.noescape.mdm.enroll');

  assert.deepEqual([...LEGACY_MANAGED_PROFILE_IDS], [
    'dev.focusfortress.ios.apps',
    'dev.focusfortress.ios.adult',
    'dev.focusfortress.macos.browsers',
    'dev.focusfortress.macos.safari',
  ]);
  // Base, enrollment, and Hive loopback profiles MUST NEVER be in the legacy removal list
  assert.equal(getLegacyProfileId(IOS_BASE_PROFILE_ID), null);
  assert.equal(getLegacyProfileId(MACOS_BASE_PROFILE_ID), null);
  assert.equal(getLegacyProfileId(MDM_ENROLL_PROFILE_ID), null);
  assert.equal(getLegacyProfileId(IOS_HIVE_VPN_PROFILE_ID), null);
  assert.equal(isLegacyManagedProfileId('dev.focusfortress.ios.base'), false);
  assert.equal(isLegacyManagedProfileId('dev.focusfortress.macos.base'), false);
  assert.equal(isLegacyManagedProfileId('dev.focusfortress.mdm.enroll'), false);
  assert.equal(isLegacyManagedProfileId('dev.focusfortress.ios.hive-loopback'), false);

  const generatedProfiles = [
    buildIosBaseProfile(DEFAULT_SETTINGS, 'no-escape.example.workers.dev', 'iphone'),
    buildIosHiveLoopbackVpnProfile(),
    buildIosAdultFilterProfile(DEFAULT_SETTINGS),
    buildIosAppBlockProfile(['com.burbn.instagram']),
    buildMacosBaseProfile(DEFAULT_SETTINGS, 'no-escape.example.workers.dev'),
    buildMacosBrowserProfile(DEFAULT_SETTINGS, lockedEff, 'no-escape.example.workers.dev'),
    buildMacosSafariFilterProfile(DEFAULT_SETTINGS),
    buildMdmEnrollmentProfile(
      'no-escape.example.workers.dev',
      'com.apple.mgmt.External.test',
      new Uint8Array([1, 2, 3]),
      'no-escape-enroll',
      'mac-pro',
    ),
  ];
  for (const profileXml of generatedProfiles) {
    assert.ok(profileXml.includes('<string>No Escape</string>'), 'PayloadOrganization must be No Escape');
    assert.ok(profileXml.includes('dev.noescape.'), 'Profile must use dev.noescape.* identifiers');
    assert.ok(!/focus.?fortress|focusfortress/i.test(profileXml), 'New profiles must not emit legacy brand');
  }

  // Test reconcileAllDevices upgrading live enrolled iPhone & Mac cleanly without touching base/enroll profiles
  resetSchemaBootstrapCache();
  const migMock = createMockD1();
  const migEnv: Env = { DB: migMock.db, MDM_CA_CERT: 'unit-test-mode' };
  const ctx = makeCtx();
  const baseUrl = 'https://no-escape-quickstart.workers.dev';
  await worker.fetch(new Request(`${baseUrl}/api/status`), migEnv, ctx);

  // Seed already-enrolled devices carrying pre-upgrade hashes
  migMock.devices.set('IPHONE-LIVE-1', {
    udid: 'IPHONE-LIVE-1',
    name: 'Evan iPhone',
    platform: 'iOS',
    topic: 'com.apple.mgmt.External.test',
    token_hex: '',
    push_magic: '',
    last_seen: 1000,
    last_policy_hash: 'old-hash-ios',
    last_base_hash: 'old-base-ios',
    installed_apps_json: '[]',
  });
  migMock.devices.set('MAC-LIVE-1', {
    udid: 'MAC-LIVE-1',
    name: 'Evan MacBook',
    platform: 'macOS',
    topic: 'com.apple.mgmt.External.test',
    token_hex: '',
    push_magic: '',
    last_seen: 1000,
    last_policy_hash: 'old-hash-mac',
    last_base_hash: 'old-base-mac',
    installed_apps_json: '[]',
  });

  // Enable Adult Shield + Safari filter + create active locked session blocking iOS apps & URLs
  await worker.fetch(
    new Request(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adult_shield_enabled: true, adult_safari_filter: true }),
    }),
    migEnv,
    ctx,
  );
  const migBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Social',
        domains: ['instagram.com'],
        url_patterns: ['instagram.com/*'],
        ios_bundle_ids: ['com.burbn.instagram'],
      }),
    }),
    migEnv,
    ctx,
  );
  const migBl = ((await migBlRes.json()) as { blocklist: Blocklist }).blocklist;
  migMock.mdmCommands.length = 0;

  // Create active instant session -> triggers reconcileAllDevices on both live devices
  await worker.fetch(
    new Request(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Upgrade Check',
        kind: 'instant',
        duration_minutes: 30,
        blocklist_ids: [migBl.id],
        locked: false,
      }),
    }),
    migEnv,
    ctx,
  );

  // Force reconcile to verify all 4 updatable profiles emit InstallProfile(dev.noescape.*) + RemoveProfile(dev.focusfortress.*)
  migMock.mdmCommands.length = 0;
  await reconcileAllDevices(migEnv, 'no-escape.example.workers.dev', true);

  const iphoneCmds = migMock.mdmCommands.filter((c) => c.udid === 'IPHONE-LIVE-1');
  const iphoneRemovedIds = iphoneCmds
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'RemoveProfile')
    .map((c) => String(c.Identifier));
  const iphoneInstalledIds = iphoneCmds
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'InstallProfile')
    .map((c) => {
      const inner = parsePlistXml(new TextDecoder().decode(c.Payload as Uint8Array)) as Record<string, unknown>;
      return String(inner.PayloadIdentifier);
    });
  assert.ok(iphoneInstalledIds.includes(IOS_APPS_PROFILE_ID), 'iPhone must install dev.noescape.ios.apps');
  assert.ok(iphoneInstalledIds.includes(IOS_ADULT_PROFILE_ID), 'iPhone must install dev.noescape.ios.adult');
  assert.ok(iphoneRemovedIds.includes('dev.focusfortress.ios.apps'), 'iPhone must remove legacy ios.apps');
  assert.ok(iphoneRemovedIds.includes('dev.focusfortress.ios.adult'), 'iPhone must remove legacy ios.adult');
  assert.ok(!iphoneRemovedIds.includes('dev.focusfortress.ios.base'), 'NEVER remove legacy ios.base');
  assert.ok(!iphoneRemovedIds.includes('dev.focusfortress.mdm.enroll'), 'NEVER remove legacy mdm.enroll');
  assert.ok(!iphoneRemovedIds.includes('dev.focusfortress.ios.hive-loopback'), 'NEVER remove legacy hive-loopback');
  // Ensure dev.noescape.ios.apps is installed BEFORE dev.focusfortress.ios.apps is removed (zero unblock gap)
  const iosInstallIdx = iphoneCmds.findIndex((c) => c.command_type === 'InstallProfile:iOSApps');
  const iosLegacyRmIdx = iphoneCmds.findIndex((c) => c.command_type === 'RemoveProfile:Legacy:dev.focusfortress.ios.apps');
  assert.ok(iosInstallIdx >= 0 && iosLegacyRmIdx > iosInstallIdx, 'Install dev.noescape.ios.apps before removing legacy');

  const macCmds = migMock.mdmCommands.filter((c) => c.udid === 'MAC-LIVE-1');
  const macRemovedIds = macCmds
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'RemoveProfile')
    .map((c) => String(c.Identifier));
  const macInstalledIds = macCmds
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'InstallProfile')
    .map((c) => {
      const inner = parsePlistXml(new TextDecoder().decode(c.Payload as Uint8Array)) as Record<string, unknown>;
      return String(inner.PayloadIdentifier);
    });
  assert.ok(macInstalledIds.includes(MACOS_BROWSER_PROFILE_ID), 'Mac must install dev.noescape.macos.browsers');
  assert.ok(macInstalledIds.includes(MACOS_SAFARI_PROFILE_ID), 'Mac must install dev.noescape.macos.safari');
  assert.ok(macRemovedIds.includes('dev.focusfortress.macos.browsers'), 'Mac must remove legacy macos.browsers');
  assert.ok(macRemovedIds.includes('dev.focusfortress.macos.safari'), 'Mac must remove legacy macos.safari');
  assert.ok(!macRemovedIds.includes('dev.focusfortress.macos.base'), 'NEVER remove legacy macos.base');
  assert.ok(!macRemovedIds.includes('dev.focusfortress.mdm.enroll'), 'NEVER remove legacy mdm.enroll');

  // Verify disabling adult shield + ending session removes BOTH dev.noescape.* and legacy dev.focusfortress.* session/filter profiles
  const migStatus = (await (await worker.fetch(new Request(`${baseUrl}/api/status`), migEnv, ctx)).json()) as {
    sessions: Session[];
  };
  for (const s of migStatus.sessions) {
    await worker.fetch(new Request(`${baseUrl}/api/sessions/${s.id}`, { method: 'DELETE' }), migEnv, ctx);
  }
  await worker.fetch(
    new Request(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adult_shield_enabled: false, adult_safari_filter: false }),
    }),
    migEnv,
    ctx,
  );
  migMock.mdmCommands.length = 0;
  await reconcileAllDevices(migEnv, 'no-escape.example.workers.dev', true);
  const iphoneFreeRemoved = migMock.mdmCommands
    .filter((c) => c.udid === 'IPHONE-LIVE-1')
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'RemoveProfile')
    .map((c) => String(c.Identifier));
  assert.ok(iphoneFreeRemoved.includes(IOS_APPS_PROFILE_ID));
  assert.ok(iphoneFreeRemoved.includes('dev.focusfortress.ios.apps'));
  assert.ok(iphoneFreeRemoved.includes(IOS_ADULT_PROFILE_ID));
  assert.ok(iphoneFreeRemoved.includes('dev.focusfortress.ios.adult'));
  const macFreeRemoved = migMock.mdmCommands
    .filter((c) => c.udid === 'MAC-LIVE-1')
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'RemoveProfile')
    .map((c) => String(c.Identifier));
  assert.ok(macFreeRemoved.includes(MACOS_BROWSER_PROFILE_ID));
  assert.ok(macFreeRemoved.includes('dev.focusfortress.macos.browsers'));
  assert.ok(macFreeRemoved.includes(MACOS_SAFARI_PROFILE_ID));
  assert.ok(macFreeRemoved.includes('dev.focusfortress.macos.safari'));

  // Test ProfileList handling in handleMdmConnect: removes ONLY legacy session/filter profiles, NEVER base/enroll
  migMock.mdmCommands.length = 0;
  const profileListAck = buildPlistXml({
    UDID: 'IPHONE-LIVE-1',
    Status: 'Acknowledged',
    CommandUUID: 'CMD-PROFILE-LIST-1',
    ProfileList: [
      { PayloadIdentifier: 'dev.focusfortress.mdm.enroll' },
      { PayloadIdentifier: 'dev.focusfortress.ios.base' },
      { PayloadIdentifier: 'dev.focusfortress.ios.hive-loopback' },
      { PayloadIdentifier: 'dev.focusfortress.ios.apps' },
      { PayloadIdentifier: 'dev.focusfortress.ios.adult' },
      { PayloadIdentifier: 'dev.noescape.ios.apps' },
    ],
  });
  const connectResp = await handleMdmConnect(
    new Request(`${baseUrl}/mdm/connect`, { method: 'PUT', body: profileListAck }),
    migEnv,
  );
  assert.equal(connectResp.status, 200);
  const firstDispatchedPlist = await connectResp.text();
  const firstDispatched = parsePlistXml(firstDispatchedPlist) as Record<string, unknown>;
  const firstInner = firstDispatched.Command as Record<string, unknown>;
  assert.equal(firstInner.RequestType, 'RemoveProfile');
  assert.equal(firstInner.Identifier, 'dev.focusfortress.ios.apps');

  const profileListQueuedIds = migMock.mdmCommands
    .map(parseQueuedCmd)
    .filter((c) => c.RequestType === 'RemoveProfile')
    .map((c) => String(c.Identifier));
  assert.deepEqual(profileListQueuedIds, [
    'dev.focusfortress.ios.apps',
    'dev.focusfortress.ios.adult',
  ]);

  // Verify extension update manifest uses no-escape-shield.crx
  await worker.fetch(
    new Request(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ browser_extension_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }),
    }),
    migEnv,
    ctx,
  );
  const extXmlRes = await worker.fetch(new Request(`${baseUrl}/ext/updates.xml`), migEnv, ctx);
  assert.equal(extXmlRes.status, 200);
  const extXml = await extXmlRes.text();
  assert.ok(extXml.includes('/ext/no-escape-shield.crx'));
  assert.ok(!extXml.includes('focus-fortress'));
}
