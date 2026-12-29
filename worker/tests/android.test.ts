import assert from 'node:assert/strict';
import { resetSchemaBootstrapCache } from '../src/db.ts';
import worker from '../src/index.ts';
import { reconcileAllDevices } from '../src/mdm.ts';
import type { AndroidPolicyResponse, Blocklist, Env, Session } from '../src/types.ts';
import { createMockD1, makeCtx } from './helpers.ts';

export async function runAndroidTests(): Promise<void> {
  resetSchemaBootstrapCache();
  const mock = createMockD1();
  const adminToken = 'super-secret-admin-token';
  const env: Env = { DB: mock.db, ADMIN_TOKEN: adminToken };
  const ctx = makeCtx();
  const baseUrl = 'https://no-escape-android.workers.dev';
  const adminHeaders = {
    'content-type': 'application/json',
    'x-no-escape-token': adminToken,
  };

  // 1. Dashboard UI renders Android (Device Owner) enrollment + curated package presets
  const uiRes = await worker.fetch(new Request(`${baseUrl}/`), env, ctx);
  assert.equal(uiRes.status, 200);
  const uiHtml = await uiRes.text();
  assert.ok(uiHtml.includes('Android (Device Owner)'));
  assert.ok(uiHtml.includes('Path A — Zero Wipe via ADB'));
  assert.ok(uiHtml.includes('Path B — Factory Reset 6-Tap QR Provisioning'));
  assert.ok(uiHtml.includes('Fallback — Private DNS / DoH'));
  assert.ok(uiHtml.includes('com.zhiliaoapp.musically'));
  assert.ok(uiHtml.includes('com.instagram.android'));
  assert.ok(uiHtml.includes('com.twitter.android'));
  assert.ok(uiHtml.includes('com.google.android.youtube'));

  // 2. Register an Android Device Owner device via /api/devices/enroll
  const unauthEnroll = await worker.fetch(
    new Request(`${baseUrl}/api/devices/enroll`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ platform: 'android', device_name: 'Pixel 9' }),
    }),
    env,
    ctx,
  );
  assert.equal(unauthEnroll.status, 401, 'Admin auth required to register Android device');

  const enrollRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/enroll`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ platform: 'android', device_name: 'Pixel 9' }),
    }),
    env,
    ctx,
  );
  assert.equal(enrollRes.status, 200);
  const enrollBody = (await enrollRes.json()) as {
    ok: boolean;
    device: { udid: string; id: string; name: string; platform: string };
    device_token: string;
    provisioning_qr: Record<string, unknown>;
    provisioning_qr_url: string;
    setup_script_url: string;
    doh_url: string;
    private_dns_host: string | null;
  };
  assert.equal(enrollBody.ok, true);
  assert.equal(enrollBody.device.platform, 'android');
  assert.equal(enrollBody.device.name, 'Pixel 9');
  assert.match(enrollBody.device_token, /^[a-f0-9]{64}$/);
  assert.equal(enrollBody.doh_url, `${baseUrl}/dns-query/${enrollBody.device.udid}`);

  const deviceId = enrollBody.device.udid;
  const deviceToken = enrollBody.device_token;

  // Verify /api/status lists the Android device and NEVER leaks device_token
  const statusRes = await worker.fetch(new Request(`${baseUrl}/api/status`), env, ctx);
  assert.equal(statusRes.status, 200);
  const statusRaw = await statusRes.text();
  assert.ok(!statusRaw.includes(deviceToken), 'GET /api/status must never expose Android device token');
  const statusData = JSON.parse(statusRaw) as {
    devices: Array<{ udid: string; platform: string; android_meta?: Record<string, unknown> }>;
  };
  const listedDev = statusData.devices.find((d) => d.udid === deviceId);
  assert.ok(listedDev, 'Android device must appear in /api/status');
  assert.equal(listedDev.platform, 'android');

  // 3. GET /api/android/policy auth failures (missing / invalid bearer token)
  const noTokRes = await worker.fetch(new Request(`${baseUrl}/api/android/policy`), env, ctx);
  assert.equal(noTokRes.status, 401);

  const badTokRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy`, {
      headers: { Authorization: 'Bearer wrong-token' },
    }),
    env,
    ctx,
  );
  assert.equal(badTokRes.status, 401);

  const badQueryTokRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy?token=wrong-token`),
    env,
    ctx,
  );
  assert.equal(badQueryTokRes.status, 401);

  // 4. GET /api/android/policy idle / unlocked state
  const idlePolicyRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy`, {
      headers: { Authorization: `Bearer ${deviceToken}` },
    }),
    env,
    ctx,
  );
  assert.equal(idlePolicyRes.status, 200);
  const idlePolicy = (await idlePolicyRes.json()) as AndroidPolicyResponse;
  assert.equal(idlePolicy.version, 1);
  assert.equal(idlePolicy.device_id, deviceId);
  assert.equal(idlePolicy.server_host, 'no-escape-android.workers.dev');
  assert.equal(idlePolicy.locked, false);
  assert.deepEqual(idlePolicy.active_sessions, []);
  assert.deepEqual(idlePolicy.blocked_packages, []);
  assert.deepEqual(idlePolicy.blocked_domains, []);
  assert.equal(idlePolicy.private_dns_host, null);
  assert.equal(idlePolicy.doh_url, `${baseUrl}/dns-query/${deviceId}`);
  assert.equal(idlePolicy.restrictions.disallow_uninstall_dpc, true);
  assert.equal(idlePolicy.restrictions.disallow_factory_reset, false);
  assert.equal(idlePolicy.restrictions.disallow_config_date_time, false);
  assert.equal(idlePolicy.restrictions.disallow_debugging_features, false);
  assert.equal(idlePolicy.poll_interval_seconds, 60);
  assert.equal(typeof idlePolicy.updated_at, 'number');

  // Configure Cloudflare Gateway DoH URL -> private_dns_host derives hostname automatically
  const gwSetRes = await worker.fetch(
    new Request(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ gateway_doh_url: 'https://abc123.cloudflare-gateway.com/dns-query' }),
    }),
    env,
    ctx,
  );
  assert.equal(gwSetRes.status, 200);

  // 5. Create blocklist with android_packages + active locked instant session
  const blRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'Android Social',
        domains: ['x.com', 'youtube.com'],
        android_packages: ['com.zhiliaoapp.musically', 'com.instagram.android'],
      }),
    }),
    env,
    ctx,
  );
  assert.equal(blRes.status, 200);
  const bl = ((await blRes.json()) as { blocklist: Blocklist }).blocklist;
  assert.deepEqual(bl.android_packages, ['com.instagram.android', 'com.zhiliaoapp.musically']);

  const sessRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'Deep Focus',
        kind: 'instant',
        duration_minutes: 60,
        blocklist_ids: [bl.id],
        locked: true,
      }),
    }),
    env,
    ctx,
  );
  assert.equal(sessRes.status, 200);
  const sess = ((await sessRes.json()) as { session: Session }).session;

  // Verify reconcileAllDevices skips Android (no Apple MDM commands queued for Android!)
  await reconcileAllDevices(env, 'no-escape-android.workers.dev', true);
  assert.equal(
    mock.mdmCommands.filter((c) => c.udid === deviceId).length,
    0,
    'reconcileAllDevices must never queue Apple MDM commands for Android devices',
  );

  // 6. GET /api/android/policy during active locked session (test ?token= auth too)
  const lockedPolicyRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy?token=${encodeURIComponent(deviceToken)}`),
    env,
    ctx,
  );
  assert.equal(lockedPolicyRes.status, 200);
  const lockedPolicy = (await lockedPolicyRes.json()) as AndroidPolicyResponse;
  assert.equal(lockedPolicy.version, 1);
  assert.equal(lockedPolicy.device_id, deviceId);
  assert.equal(lockedPolicy.locked, true);
  assert.equal(lockedPolicy.active_sessions.length, 1);
  assert.equal(lockedPolicy.active_sessions[0].id, sess.id);
  assert.equal(lockedPolicy.active_sessions[0].name, 'Deep Focus');
  assert.equal(lockedPolicy.active_sessions[0].ends_at, sess.ends_at * 1000);
  assert.deepEqual(lockedPolicy.blocked_packages, [
    'com.instagram.android',
    'com.zhiliaoapp.musically',
  ]);
  assert.ok(lockedPolicy.blocked_domains.includes('x.com'));
  assert.ok(lockedPolicy.blocked_domains.includes('youtube.com'));
  assert.equal(lockedPolicy.private_dns_host, 'abc123.cloudflare-gateway.com');
  assert.deepEqual(lockedPolicy.restrictions, {
    disallow_config_private_dns: true,
    disallow_config_vpn: true,
    disallow_config_date_time: true,
    disallow_safe_boot: true,
    disallow_factory_reset: true,
    disallow_uninstall_dpc: true,
    disallow_install_unknown_sources: true,
    disallow_debugging_features: false,
  });

  // 7. 423 Locked enforcement on Android blocklist packages & Android device deletion/edits
  const removePkgRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists/${bl.id}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ android_packages: ['com.instagram.android'] }),
    }),
    env,
    ctx,
  );
  assert.equal(removePkgRes.status, 423, 'Removing Android package from locked blocklist must return 423');

  const addPkgRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists/${bl.id}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        android_packages: ['com.instagram.android', 'com.zhiliaoapp.musically', 'com.twitter.android'],
      }),
    }),
    env,
    ctx,
  );
  assert.equal(addPkgRes.status, 200, 'Tightening locked blocklist with new Android package must succeed');

  // Tighten per-device Android packages + restrictions while locked (allowed)
  const tightenDevRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        android_packages: ['com.reddit.frontpage'],
        restrictions: { disallow_debugging_features: true },
      }),
    }),
    env,
    ctx,
  );
  assert.equal(tightenDevRes.status, 200);

  // Weakening per-device Android packages while locked must return 423
  const weakenDevPkgRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ android_packages: [] }),
    }),
    env,
    ctx,
  );
  assert.equal(weakenDevPkgRes.status, 423, 'Removing per-device Android package while locked must return 423');

  // Weakening per-device restriction while locked must return 423
  const weakenDevRestRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ restrictions: { disallow_debugging_features: false } }),
    }),
    env,
    ctx,
  );
  assert.equal(weakenDevRestRes.status, 423, 'Weakening Android restriction while locked must return 423');

  // Deleting Android device while locked must return 423
  const deleteLockedDevRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
      headers: adminHeaders,
    }),
    env,
    ctx,
  );
  assert.equal(deleteLockedDevRes.status, 423, 'Deleting Android device during active locked session must return 423');

  // Verify tightened packages appear in policy
  const tightenedPolicyRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy`, {
      headers: { Authorization: `Bearer ${deviceToken}` },
    }),
    env,
    ctx,
  );
  const tightenedPolicy = (await tightenedPolicyRes.json()) as AndroidPolicyResponse;
  assert.deepEqual(tightenedPolicy.blocked_packages, [
    'com.instagram.android',
    'com.reddit.frontpage',
    'com.twitter.android',
    'com.zhiliaoapp.musically',
  ]);
  assert.equal(tightenedPolicy.restrictions.disallow_debugging_features, true);

  // 8. POST /api/android/checkin (auth check + persistence)
  const unauthCheckin = await worker.fetch(
    new Request(`${baseUrl}/api/android/checkin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dpc_version: '1.0.0' }),
    }),
    env,
    ctx,
  );
  assert.equal(unauthCheckin.status, 401);

  const checkinRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/checkin`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${deviceToken}`,
      },
      body: JSON.stringify({
        dpc_version: '1.2.0',
        device_owner_active: true,
        hidden_packages_count: 4,
        private_dns_mode: 'hostname',
        android_sdk: 34,
      }),
    }),
    env,
    ctx,
  );
  assert.equal(checkinRes.status, 200);
  const checkinBody = (await checkinRes.json()) as { ok: boolean; server_time: number };
  assert.equal(checkinBody.ok, true);
  assert.equal(typeof checkinBody.server_time, 'number');

  // Checkin metadata persisted cleanly on /api/status
  const statusAfterRes = await worker.fetch(new Request(`${baseUrl}/api/status`), env, ctx);
  const statusAfter = (await statusAfterRes.json()) as {
    devices: Array<{
      udid: string;
      last_seen: number;
      android_meta?: {
        dpc_version?: string;
        device_owner_active?: boolean;
        hidden_packages_count?: number;
        private_dns_mode?: string;
        android_sdk?: number;
      };
    }>;
  };
  const checkedDev = statusAfter.devices.find((d) => d.udid === deviceId);
  assert.ok(checkedDev);
  assert.ok(checkedDev.last_seen > 0);
  assert.equal(checkedDev.android_meta?.dpc_version, '1.2.0');
  assert.equal(checkedDev.android_meta?.device_owner_active, true);
  assert.equal(checkedDev.android_meta?.hidden_packages_count, 4);
  assert.equal(checkedDev.android_meta?.private_dns_mode, 'hostname');
  assert.equal(checkedDev.android_meta?.android_sdk, 34);

  // 9. GET /api/android/provisioning-qr/:deviceId (admin auth + exact Android Enterprise fields)
  const unauthQr = await worker.fetch(
    new Request(`${baseUrl}/api/android/provisioning-qr/${encodeURIComponent(deviceId)}`),
    env,
    ctx,
  );
  assert.equal(unauthQr.status, 401);

  const missingQr = await worker.fetch(
    new Request(`${baseUrl}/api/android/provisioning-qr/nonexistent`, { headers: adminHeaders }),
    env,
    ctx,
  );
  assert.equal(missingQr.status, 404);

  const qrRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/provisioning-qr/${encodeURIComponent(deviceId)}`, {
      headers: adminHeaders,
    }),
    env,
    ctx,
  );
  assert.equal(qrRes.status, 200);
  const qr = (await qrRes.json()) as Record<string, unknown>;
  assert.equal(
    qr['android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME'],
    'com.noescape.dpc/.NoEscapeDeviceAdminReceiver',
  );
  assert.ok(
    String(qr['android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION']).includes(
      'no-escape-dpc-release.apk',
    ),
  );
  assert.equal(qr['android.app.extra.PROVISIONING_SKIP_ENCRYPTION'], false);
  assert.equal(qr['android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED'], true);
  const extras = qr['android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE'] as Record<string, string>;
  assert.equal(extras.server_url, baseUrl);
  assert.equal(extras.device_token, deviceToken);

  // 10. GET /api/android/setup-script/:deviceId (admin auth + shell script contents)
  const unauthScript = await worker.fetch(
    new Request(`${baseUrl}/api/android/setup-script/${encodeURIComponent(deviceId)}`),
    env,
    ctx,
  );
  assert.equal(unauthScript.status, 401);

  const scriptRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/setup-script/${encodeURIComponent(deviceId)}`, {
      headers: adminHeaders,
    }),
    env,
    ctx,
  );
  assert.equal(scriptRes.status, 200);
  assert.ok((scriptRes.headers.get('content-type') || '').includes('text/x-shellscript'));
  const scriptText = await scriptRes.text();
  assert.ok(scriptText.includes('adb install -r'));
  assert.ok(scriptText.includes('adb shell dpm set-device-owner com.noescape.dpc/.NoEscapeDeviceAdminReceiver'));
  assert.ok(scriptText.includes('adb shell am broadcast -a com.noescape.dpc.CONFIGURE'));
  assert.ok(scriptText.includes('--es server_url'));
  assert.ok(scriptText.includes('--es device_token'));
  assert.ok(scriptText.includes(baseUrl));
  assert.ok(scriptText.includes(deviceToken));

  // 11. Permanent always-on session reflected in GET /api/android/policy (ends_at = null, locked = true)
  resetSchemaBootstrapCache();
  const mockPerm = createMockD1();
  const envPerm: Env = { DB: mockPerm.db, ADMIN_TOKEN: adminToken };
  const permEnroll = await worker.fetch(
    new Request(`${baseUrl}/api/devices/enroll`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ platform: "android", device_name: "Always-On Phone" }),
    }),
    envPerm,
    ctx,
  );
  const permEnrollBody = (await permEnroll.json()) as { device: { udid: string }; device_token: string };
  const permBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "Permanent Blocks", android_packages: ["com.snapchat.android"] }),
    }),
    envPerm,
    ctx,
  );
  const permBl = ((await permBlRes.json()) as { blocklist: Blocklist }).blocklist;
  const permSessRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "24/7 Guard", kind: "permanent", blocklist_ids: [permBl.id], locked: true }),
    }),
    envPerm,
    ctx,
  );
  assert.equal(permSessRes.status, 200);
  const permPolicyRes = await worker.fetch(
    new Request(`${baseUrl}/api/android/policy`, {
      headers: { Authorization: `Bearer ${permEnrollBody.device_token}` },
    }),
    envPerm,
    ctx,
  );
  assert.equal(permPolicyRes.status, 200);
  const permPolicy = (await permPolicyRes.json()) as AndroidPolicyResponse;
  assert.equal(permPolicy.locked, true);
  assert.equal(permPolicy.active_sessions.length, 1);
  assert.equal(permPolicy.active_sessions[0].ends_at, null);
  assert.deepEqual(permPolicy.blocked_packages, ["com.snapchat.android"]);

  // 12. Unlocked environment allows deleting an Android device cleanly
  resetSchemaBootstrapCache();
  const mock2 = createMockD1();
  const env2: Env = { DB: mock2.db, ADMIN_TOKEN: adminToken };
  const enroll2 = await worker.fetch(
    new Request(`${baseUrl}/api/devices/enroll`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ platform: 'android', device_name: 'Spare Phone' }),
    }),
    env2,
    ctx,
  );
  const dev2Id = ((await enroll2.json()) as { device: { udid: string } }).device.udid;
  const del2 = await worker.fetch(
    new Request(`${baseUrl}/api/devices/${encodeURIComponent(dev2Id)}`, {
      method: 'DELETE',
      headers: adminHeaders,
    }),
    env2,
    ctx,
  );
  assert.equal(del2.status, 200, 'Deleting Android device with no active locked session must succeed');
}
