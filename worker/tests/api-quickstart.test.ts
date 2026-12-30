import assert from 'node:assert/strict';
import { resetSchemaBootstrapCache } from '../src/db.ts';
import worker, { getSetupStatus } from '../src/index.ts';
import { DEFAULT_SETTINGS } from '../src/policy.ts';
import type { Blocklist, Env, Session } from '../src/types.ts';
import { buildDnsQuery, createMockD1, makeCtx } from './helpers.ts';

export async function runApiQuickstartTests(): Promise<void> {
  // 6. Auto-schema bootstrap on fresh empty D1 + Full DNS-only Quick Start flow (no APNs/MDM CA)
  resetSchemaBootstrapCache();
  const mock = createMockD1();
  const quickEnv: Env = { DB: mock.db };
  const ctx = makeCtx();
  const baseUrl = 'https://no-escape-quickstart.workers.dev';

  // Dashboard HTML renders cleanly with No Escape branding and custom geometric mark
  const htmlRes = await worker.fetch(new Request(`${baseUrl}/`), quickEnv, ctx);
  assert.equal(htmlRes.status, 200);
  const htmlText = await htmlRes.text();
  assert.ok(htmlText.includes('<title>No Escape</title>'));
  assert.ok(htmlText.includes('class="brand-name">No Escape<'));
  assert.ok(htmlText.includes('Spend more time on the valuable things in life'), 'Dashboard HTML must display the canonical No Escape motto');
  assert.ok(!htmlText.includes('Spend more time on the valuable things in life.'), 'Dashboard HTML motto must not have a trailing period');
  assert.ok(!htmlText.includes('Spend more time in valuable things in life.'), 'Dashboard HTML must not use superseded motto wording');
  assert.ok(
    htmlText.includes('M36 12 H92 L99 19 L83 35 H49 L35 49 V83 L19 99 L12 92 V36 Z') &&
      htmlText.includes('M109 29 L116 36 V92 L92 116 H36 L29 109 L45 93 H79 L93 79 V45 Z') &&
      htmlText.includes('M50.5 45.5 L53 43 H75 L85 53 V75 L82.5 77.5 Z') &&
      htmlText.includes('M45.5 50.5 L77.5 82.5 L75 85 H53 L43 75 V53 Z'),
    'Dashboard HTML must render the canonical Monolith Lock No Escape mark',
  );
  assert.ok(
    htmlText.includes('rel="icon" type="image/svg+xml"') &&
      htmlText.includes(encodeURIComponent('M36 12 H92 L99 19 L83 35 H49 L35 49 V83 L19 99 L12 92 V36 Z')),
    'Dashboard HTML must include the canonical Monolith Lock SVG favicon',
  );
  assert.ok(
    !htmlText.includes('M16 5.5L24.5 9.2') &&
      !htmlText.includes('M12.5 12L19.5 19') &&
      !htmlText.includes('#2F80ED') &&
      !htmlText.includes('#56CCF2') &&
      !htmlText.includes('M12.8 15.9L15 18.1') &&
      !htmlText.includes('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'),
    'Dashboard HTML must not render legacy shield-with-X, blue shield, shield-with-checkmark, or generic shield paths',
  );
  assert.ok(
    !htmlText.includes('M9.5 23.5V8.5H13.1L18.9 17.6V8.5H22.5V23.5H18.9L13.1 14.4V23.5H9.5Z'),
    'Dashboard HTML must not render the replaced temporary N mark',
  );
  assert.ok(!/focus\s*fortress/i.test(htmlText), 'Dashboard HTML must not contain legacy brand');
  assert.ok(htmlText.includes('sessions-setup-strip'));
  assert.ok(htmlText.includes('./scripts/setup.sh --add-mdm'));

  // First API call against empty D1 auto-creates all tables/indexes in 1 batch
  assert.equal(mock.tables.size, 0, 'DB should start completely empty');
  const statusRes1 = await worker.fetch(new Request(`${baseUrl}/api/status`), quickEnv, ctx);
  assert.equal(statusRes1.status, 200);
  assert.equal(mock.getSchemaBatchCalls(), 1, 'ensureSchema should run once on cold start');
  assert.ok(mock.tables.has('blocklists') && mock.tables.has('sessions') && mock.tables.has('settings'));
  assert.ok(mock.indexes.has('idx_mdm_cmd_udid_status') && mock.indexes.has('idx_audit_ts'));

  const statusBody1 = (await statusRes1.json()) as {
    auth_required: boolean;
    setup_status: {
      admin_token_configured: boolean;
      mdm_ca_configured: boolean;
      apns_configured: boolean;
      gateway_configured: boolean;
      apple_mdm_ready: boolean;
    };
  };
  assert.equal(statusBody1.auth_required, false);
  assert.deepEqual(statusBody1.setup_status, {
    admin_token_configured: false,
    mdm_ca_configured: false,
    apns_configured: false,
    gateway_configured: false,
    apple_mdm_ready: false,
  });

  // Second API call reuses isolate cache (zero extra DDL batches)
  const statusRes2 = await worker.fetch(new Request(`${baseUrl}/api/status`), quickEnv, ctx);
  assert.equal(statusRes2.status, 200);
  assert.equal(mock.getSchemaBatchCalls(), 1, 'ensureSchema must be cached per isolate');

  // Create blocklist & locked instant session without APNs/MDM CA
  const createBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Quick Start Distractions',
        domains: ['x.com', 'reddit.com'],
        santa_rules: [{ rule_type: 'SIGNINGID', identifier: '53Q6R32WPB:com.hnc.Discord' }],
      }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(createBlRes.status, 200);
  const createdBl = ((await createBlRes.json()) as { blocklist: Blocklist }).blocklist;

  const createSessRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Deep Work',
        kind: 'instant',
        duration_minutes: 60,
        blocklist_ids: [createdBl.id],
        locked: true,
      }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(createSessRes.status, 200);
  const createdSess = ((await createSessRes.json()) as { session: Session }).session;

  // DoH endpoint blocks x.com with NXDOMAIN in DNS-only mode
  const dohRes = await worker.fetch(
    new Request(`${baseUrl}/dns-query/macbook`, {
      method: 'POST',
      headers: { 'content-type': 'application/dns-message' },
      body: buildDnsQuery('x.com'),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(dohRes.status, 200);
  const dohWire = new Uint8Array(await dohRes.arrayBuffer());
  assert.equal(dohWire[3] & 0x0f, 3, 'DoH must return NXDOMAIN for blocked domain');

  // Santa sync works cleanly in DNS-only mode
  const santaPre = await worker.fetch(
    new Request(`${baseUrl}/santa/preflight/mac-01`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostname: 'mac-01', santa_version: '2025.1' }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(santaPre.status, 200);
  const santaRulesRes = await worker.fetch(
    new Request(`${baseUrl}/santa/ruledownload/mac-01`, { method: 'POST' }),
    quickEnv,
    ctx,
  );
  assert.equal(santaRulesRes.status, 200);
  const santaRulesBody = (await santaRulesRes.json()) as {
    rules: Array<{ identifier: string; policy: string }>;
  };
  assert.ok(
    santaRulesBody.rules.some(
      (r) => r.identifier === '53Q6R32WPB:com.hnc.Discord' && r.policy === 'BLOCKLIST',
    ),
  );

  // Windows enrollment script downloads cleanly in DNS-only mode
  const winRes = await worker.fetch(
    new Request(`${baseUrl}/api/devices/enroll`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ platform: 'Windows', device_name: 'workstation' }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(winRes.status, 200);
  const winPs1 = await winRes.text();
  assert.ok(winPs1.includes('no-escape-quickstart.workers.dev/dns-query/windows'));
  assert.ok(winPs1.includes('NoEscape-Block-UDP-53'));
  assert.ok(winPs1.includes('Applied No Escape browser policies'));

  // Settings update + Cron scheduled() run cleanly in DNS-only mode
  const setRes = await worker.fetch(
    new Request(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        gateway_doh_url: 'https://abc123.cloudflare-gateway.com/dns-query',
      }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(setRes.status, 200);
  await worker.scheduled({} as ScheduledController, quickEnv);

  // 7. Graceful HTTP 400 JSON on Apple MDM enrollment & MDM protocol when MDM CA/APNs missing
  for (const platform of ['macOS', 'iOS']) {
    const mdmEnrollRes = await worker.fetch(
      new Request(`${baseUrl}/api/devices/enroll`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ platform, device_name: 'my-device' }),
      }),
      quickEnv,
      ctx,
    );
    assert.equal(mdmEnrollRes.status, 400, `${platform} enroll without MDM CA must return 400`);
    const errBody = (await mdmEnrollRes.json()) as {
      error: string;
      code: string;
      next_step: string;
    };
    assert.equal(errBody.code, 'APPLE_MDM_NOT_CONFIGURED');
    assert.equal(errBody.next_step, './scripts/setup.sh --add-mdm');
    assert.ok(errBody.error.includes('./scripts/setup.sh --add-mdm'));
  }

  const checkinRes = await worker.fetch(
    new Request(`${baseUrl}/mdm/checkin`, { method: 'PUT', body: '<plist/>' }),
    quickEnv,
    ctx,
  );
  assert.equal(checkinRes.status, 400);
  const connectRes = await worker.fetch(
    new Request(`${baseUrl}/mdm/connect`, { method: 'PUT', body: '<plist/>' }),
    quickEnv,
    ctx,
  );
  assert.equal(connectRes.status, 400);

  // 8. setup_status accuracy across partial and full configurations
  const partialStatus = getSetupStatus(
    {
      DB: mock.db,
      ADMIN_TOKEN: 'secret-token',
      MDM_CA_CERT: '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----',
      MDM_CA_KEY: '-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----',
      CF_GATEWAY_ACCOUNT_ID: 'acct',
      CF_GATEWAY_API_TOKEN: 'tok',
      CF_GATEWAY_LIST_ID: 'list',
    },
    DEFAULT_SETTINGS,
  );
  assert.deepEqual(partialStatus, {
    admin_token_configured: true,
    mdm_ca_configured: true,
    apns_configured: false,
    gateway_configured: true,
    apple_mdm_ready: false,
  });

  const fullStatus = getSetupStatus(
    {
      DB: mock.db,
      ADMIN_TOKEN: 'secret-token',
      MDM_CA_CERT: '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----',
      MDM_CA_KEY: '-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----',
      APNS_CERT: { fetch: async () => new Response('ok') } as unknown as Fetcher,
      APNS_TOPIC: 'com.apple.mgmt.External.1234',
    },
    { ...DEFAULT_SETTINGS, gateway_doh_url: 'https://demo.cloudflare-gateway.com/dns-query' },
  );
  assert.deepEqual(fullStatus, {
    admin_token_configured: true,
    mdm_ca_configured: true,
    apns_configured: true,
    gateway_configured: true,
    apple_mdm_ready: true,
  });

  // 9. 423 Locked strictly enforced on active locked sessions & their blocklists via HTTP API
  const disableLockedRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions/${createdSess.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(disableLockedRes.status, 423, 'Disabling active locked session must return 423');

  const unlockLockedRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions/${createdSess.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locked: false }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(unlockLockedRes.status, 423, 'Unlocking active locked session must return 423');

  const deleteLockedRes = await worker.fetch(
    new Request(`${baseUrl}/api/sessions/${createdSess.id}`, { method: 'DELETE' }),
    quickEnv,
    ctx,
  );
  assert.equal(deleteLockedRes.status, 423, 'Deleting active locked session must return 423');

  const weakenBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists/${createdBl.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ domains: ['x.com'] }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(weakenBlRes.status, 423, 'Removing domain from locked blocklist must return 423');

  const tightenBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists/${createdBl.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ domains: ['x.com', 'reddit.com', 'tiktok.com'] }),
    }),
    quickEnv,
    ctx,
  );
  assert.equal(tightenBlRes.status, 200, 'Tightening locked blocklist by adding domain must succeed');

  const deleteBlRes = await worker.fetch(
    new Request(`${baseUrl}/api/blocklists/${createdBl.id}`, { method: 'DELETE' }),
    quickEnv,
    ctx,
  );
  assert.equal(deleteBlRes.status, 423, 'Deleting locked blocklist must return 423');
}
