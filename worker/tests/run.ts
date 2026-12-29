import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNxdomainResponse, clampResponseTtls, parseDnsQuestion } from '../src/doh.ts';
import { resetSchemaBootstrapCache, SCHEMA_STATEMENTS } from '../src/db.ts';
import worker, { getSetupStatus } from '../src/index.ts';
import { handleMdmConnect, reconcileAllDevices } from '../src/mdm.ts';
import { buildPlistXml, parsePlistXml } from '../src/plist.ts';
import {
  buildAppConfigCommand,
  buildInstallApplicationCommand,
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
import {
  DEFAULT_SETTINGS,
  evaluatePolicy,
  shouldBlockDomain,
  verifyBlocklistEditAllowed,
} from '../src/policy.ts';
import type { Blocklist, Env, Session } from '../src/types.ts';

function createMockD1() {
  const tables = new Set<string>();
  const indexes = new Set<string>();
  const blocklists = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const devices = new Map<string, Record<string, unknown>>();
  const mdmCommands: Array<Record<string, unknown>> = [];
  const settings = new Map<string, string>();
  const auditEvents: Array<Record<string, unknown>> = [];
  let nextAuditId = 1;
  let schemaBatchCalls = 0;

  function requireTable(name: string) {
    if (!tables.has(name)) {
      throw new Error(`D1_ERROR: no such table: ${name}`);
    }
  }

  function execSql(sql: string, params: unknown[]) {
    const norm = sql.replace(/\s+/g, ' ').trim();
    const createTableMatch = /^CREATE TABLE IF NOT EXISTS (\w+)/i.exec(norm);
    if (createTableMatch) {
      tables.add(createTableMatch[1]);
      return { results: [] as Record<string, unknown>[], success: true };
    }
    const createIndexMatch = /^CREATE INDEX IF NOT EXISTS (\w+)/i.exec(norm);
    if (createIndexMatch) {
      indexes.add(createIndexMatch[1]);
      return { results: [] as Record<string, unknown>[], success: true };
    }

    if (/^SELECT key, value FROM settings/i.test(norm)) {
      requireTable('settings');
      const results = Array.from(settings.entries()).map(([key, value]) => ({ key, value }));
      return { results, success: true };
    }
    if (/^INSERT INTO settings/i.test(norm)) {
      requireTable('settings');
      settings.set(String(params[0]), String(params[1]));
      return { results: [], success: true };
    }

    if (/^SELECT .* FROM blocklists ORDER BY/i.test(norm)) {
      requireTable('blocklists');
      const results = Array.from(blocklists.values()).sort((a, b) =>
        String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()),
      );
      return { results, success: true };
    }
    if (/^SELECT .* FROM blocklists WHERE id = \?/i.test(norm)) {
      requireTable('blocklists');
      const row = blocklists.get(String(params[0]));
      return { results: row ? [row] : [], success: true };
    }
    if (/^INSERT INTO blocklists/i.test(norm)) {
      requireTable('blocklists');
      const row = {
        id: params[0],
        name: params[1],
        description: params[2],
        domains_json: params[3],
        url_patterns_json: params[4],
        ios_bundle_ids_json: params[5],
        santa_rules_json: params[6],
        created_at: params[7],
        updated_at: params[8],
      };
      blocklists.set(String(params[0]), row);
      return { results: [], success: true };
    }
    if (/^DELETE FROM blocklists WHERE id = \?/i.test(norm)) {
      requireTable('blocklists');
      blocklists.delete(String(params[0]));
      return { results: [], success: true };
    }

    if (/^DELETE FROM sessions WHERE kind = 'instant'/i.test(norm)) {
      requireTable('sessions');
      const cutoff = Number(params[0]);
      for (const [id, row] of sessions.entries()) {
        if (row.kind === 'instant' && Number(row.ends_at) > 0 && Number(row.ends_at) < cutoff) {
          sessions.delete(id);
        }
      }
      return { results: [], success: true };
    }
    if (/^SELECT .* FROM sessions ORDER BY/i.test(norm)) {
      requireTable('sessions');
      const results = Array.from(sessions.values()).sort(
        (a, b) => Number(b.created_at) - Number(a.created_at),
      );
      return { results, success: true };
    }
    if (/^INSERT INTO sessions/i.test(norm)) {
      requireTable('sessions');
      const row = {
        id: params[0],
        name: params[1],
        kind: params[2],
        blocklist_ids_json: params[3],
        all_websites: params[4],
        devices_json: params[5],
        days_json: params[6],
        start_hhmm: params[7],
        end_hhmm: params[8],
        starts_at: params[9],
        ends_at: params[10],
        locked: params[11],
        enabled: params[12],
        created_at: params[13],
        updated_at: params[14],
      };
      sessions.set(String(params[0]), row);
      return { results: [], success: true };
    }
    if (/^DELETE FROM sessions WHERE id = \?/i.test(norm)) {
      requireTable('sessions');
      sessions.delete(String(params[0]));
      return { results: [], success: true };
    }

    if (/^SELECT .* FROM devices ORDER BY/i.test(norm)) {
      requireTable('devices');
      return { results: Array.from(devices.values()), success: true };
    }
    if (/^SELECT .* FROM devices WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[0]));
      return { results: row ? [row] : [], success: true };
    }
    if (/^INSERT INTO devices \(udid, name, platform, topic, last_seen\)/i.test(norm)) {
      requireTable('devices');
      const udid = String(params[0]);
      const prev = devices.get(udid) || {
        udid,
        name: '',
        platform: 'iOS',
        topic: '',
        token_hex: '',
        push_magic: '',
        last_seen: 0,
        last_policy_hash: '',
        last_base_hash: '',
        installed_apps_json: '[]',
      };
      devices.set(udid, {
        ...prev,
        name: String(params[1]) !== '' ? params[1] : prev.name,
        platform: String(params[2]) !== '' ? params[2] : prev.platform,
        topic: String(params[3]) !== '' ? params[3] : prev.topic,
        last_seen: params[4],
      });
      return { results: [], success: true };
    }
    if (/^UPDATE devices SET last_policy_hash = \? WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[1]));
      if (row) row.last_policy_hash = params[0];
      return { results: [], success: true };
    }
    if (/^UPDATE devices SET last_base_hash = \? WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[1]));
      if (row) row.last_base_hash = params[0];
      return { results: [], success: true };
    }
    if (/^UPDATE devices SET installed_apps_json = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[2]));
      if (row) {
        row.installed_apps_json = params[0];
        row.last_seen = params[1];
      }
      return { results: [], success: true };
    }

    if (/^INSERT INTO mdm_commands/i.test(norm)) {
      requireTable('mdm_commands');
      mdmCommands.push({
        command_uuid: params[0],
        udid: params[1],
        command_type: params[2],
        payload_plist: params[3],
        status: 'queued',
        created_at: params[4],
        ack_at: null,
        response_plist: null,
      });
      return { results: [], success: true };
    }
    if (/^SELECT COUNT\(\*\) AS cnt FROM mdm_commands/i.test(norm)) {
      requireTable('mdm_commands');
      const udid = String(params[0]);
      const cnt = mdmCommands.filter((c) => c.udid === udid && c.status === 'queued').length;
      return { results: [{ cnt }], success: true };
    }
    if (/^SELECT .* FROM mdm_commands WHERE udid = \? AND status = 'queued'/i.test(norm)) {
      requireTable('mdm_commands');
      const udid = String(params[0]);
      const next = mdmCommands.find((c) => c.udid === udid && c.status === 'queued');
      return { results: next ? [next] : [], success: true };
    }
    if (/^UPDATE mdm_commands SET status = 'sent' WHERE command_uuid = \?/i.test(norm)) {
      requireTable('mdm_commands');
      const row = mdmCommands.find((c) => c.command_uuid === params[0]);
      if (row) row.status = 'sent';
      return { results: [], success: true };
    }
    if (/^UPDATE mdm_commands SET status = \?, ack_at = \?, response_plist = \? WHERE command_uuid = \?/i.test(norm)) {
      requireTable('mdm_commands');
      const row = mdmCommands.find((c) => c.command_uuid === params[3]);
      if (row) {
        row.status = params[0];
        row.ack_at = params[1];
        row.response_plist = params[2];
      }
      return { results: [], success: true };
    }
    if (/^UPDATE mdm_commands SET status = 'queued', response_plist = \? WHERE command_uuid = \?/i.test(norm)) {
      requireTable('mdm_commands');
      const row = mdmCommands.find((c) => c.command_uuid === params[1]);
      if (row) {
        row.status = 'queued';
        row.response_plist = params[0];
      }
      return { results: [], success: true };
    }

    if (/^INSERT INTO audit_events/i.test(norm)) {
      requireTable('audit_events');
      auditEvents.push({
        id: nextAuditId++,
        ts: params[0],
        source: params[1],
        device: params[2],
        detail: params[3],
      });
      return { results: [], success: true };
    }
    if (/^SELECT .* FROM audit_events ORDER BY/i.test(norm)) {
      requireTable('audit_events');
      const limit = Number(params[0] || 30);
      const results = [...auditEvents].reverse().slice(0, limit);
      return { results, success: true };
    }

    throw new Error(`Mock D1 unsupported SQL: ${norm}`);
  }

  function makeStmt(sql: string, params: unknown[] = []) {
    return {
      __sql: sql,
      __params: params,
      bind(...nextParams: unknown[]) {
        return makeStmt(sql, nextParams);
      },
      async all<T = Record<string, unknown>>() {
        return execSql(sql, params) as { results: T[]; success: boolean };
      },
      async first<T = Record<string, unknown>>() {
        const res = execSql(sql, params);
        return (res.results[0] as T | undefined) ?? null;
      },
      async run() {
        return execSql(sql, params);
      },
    };
  }

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch(stmts: Array<{ __sql: string; __params: unknown[] }>) {
      if (stmts.some((s) => /^CREATE (TABLE|INDEX)/i.test(s.__sql.trim()))) {
        schemaBatchCalls++;
      }
      return stmts.map((s) => execSql(s.__sql, s.__params));
    },
  } as unknown as D1Database;

  return {
    db,
    tables,
    indexes,
    devices,
    mdmCommands,
    getSchemaBatchCalls: () => schemaBatchCalls,
  };
}

function makeCtx(): ExecutionContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext;
}

function buildDnsQuery(domain: string): Uint8Array {
  const parts = domain.split('.');
  const out: number[] = [0xab, 0xcd, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0];
  for (const p of parts) {
    out.push(p.length);
    for (let i = 0; i < p.length; i++) out.push(p.charCodeAt(i));
  }
  out.push(0, 0, 1, 0, 1);
  return new Uint8Array(out);
}

async function main() {
  // 1. Unified Sessions + Editable Blocklists + Lock Invariants
  const lists: Blocklist[] = [
    {
      id: 'social',
      name: 'Social Feeds',
      description: '',
      domains: ['x.com', 'instagram.com'],
      url_patterns: ['youtube.com/shorts*'],
      ios_bundle_ids: ['com.burbn.instagram'],
      santa_rules: [{ rule_type: 'SIGNINGID', identifier: '53Q6R32WPB:com.hnc.Discord' }],
      created_at: 1,
      updated_at: 1,
    },
    {
      id: 'news',
      name: 'News',
      description: '',
      domains: ['news.ycombinator.com'],
      url_patterns: [],
      ios_bundle_ids: [],
      santa_rules: [],
      created_at: 1,
      updated_at: 1,
    },
  ];

  // Overnight recurring session: 19:00 -> 16:00 America/Chicago (free 16:00-19:00)
  const sessions: Session[] = [
    {
      id: 'distractions',
      name: 'Block Distractions',
      kind: 'recurring',
      blocklist_ids: ['social'],
      all_websites: false,
      devices: ['all'],
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      start_hhmm: '19:00',
      end_hhmm: '16:00',
      starts_at: 0,
      ends_at: 0,
      locked: true,
      enabled: true,
      created_at: 1,
      updated_at: 1,
    },
  ];

  // 2026-12-17 17:30 CST (23:30 UTC) -> inside free window (16:00-19:00)
  const freeEff = await evaluatePolicy(
    new Date('2026-12-17T23:30:00Z'),
    DEFAULT_SETTINGS,
    lists,
    sessions,
    'no-escape.example.workers.dev',
  );
  assert.equal(freeEff.active_sessions.length, 0, '17:30 CST should be free window');
  assert.equal(shouldBlockDomain(freeEff, 'x.com'), false);
  assert.equal(freeEff.locked_blocklist_ids.length, 0);

  // 2026-12-17 20:00 CST (2026-12-18 02:00 UTC) -> inside overnight locked session
  const lockedEff = await evaluatePolicy(
    new Date('2026-12-18T02:00:00Z'),
    DEFAULT_SETTINGS,
    lists,
    sessions,
    'no-escape.example.workers.dev',
  );
  assert.equal(lockedEff.active_sessions.length, 1);
  assert.equal(shouldBlockDomain(lockedEff, 'api.x.com'), true);
  assert.equal(shouldBlockDomain(lockedEff, 'push.apple.com'), false, 'infra domains never blocked');
  assert.ok(lockedEff.locked_blocklist_ids.includes('social'));
  assert.ok(!lockedEff.locked_blocklist_ids.includes('news'), 'unreferenced list remains editable');

  // Lock invariant: removing from locked list rejected with 423; adding to locked list succeeds
  const removeAttempt = verifyBlocklistEditAllowed(
    lists[0],
    { domains: ['instagram.com'], url_patterns: lists[0].url_patterns, ios_bundle_ids: lists[0].ios_bundle_ids, santa_rules: lists[0].santa_rules },
    true,
    false,
  );
  assert.equal(removeAttempt.ok, false);
  if (!removeAttempt.ok) assert.equal(removeAttempt.status, 423);

  const addAttempt = verifyBlocklistEditAllowed(
    lists[0],
    { domains: ['x.com', 'instagram.com', 'tiktok.com'], url_patterns: lists[0].url_patterns, ios_bundle_ids: lists[0].ios_bundle_ids, santa_rules: lists[0].santa_rules },
    true,
    false,
  );
  assert.equal(addAttempt.ok, true);

  // Unlocked edit allows full removal
  const unlockedRemove = verifyBlocklistEditAllowed(
    lists[0],
    { domains: [], url_patterns: [], ios_bundle_ids: [], santa_rules: [] },
    false,
    false,
  );
  assert.equal(unlockedRemove.ok, true);

  // 2. DoH Wire DNS Parser + NXDOMAIN + TTL Clamping
  const q = buildDnsQuery('api.X.com');
  const parsed = parseDnsQuestion(q);
  assert.equal(parsed.qname, 'api.x.com');
  const nx = buildNxdomainResponse(q, parsed.questionEnd);
  assert.equal(nx[3] & 0x0f, 3, 'RCODE must be NXDOMAIN (3)');

  const resp = new Uint8Array([
    ...q,
    0xc0, 0x0c, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x0e, 0x10, 0x00, 0x04, 1, 2, 3, 4,
  ]);
  resp[2] = 0x81;
  resp[3] = 0x80;
  resp[7] = 1;
  clampResponseTtls(resp, 30);
  const off = resp.length - 10;
  const ttl = (resp[off] << 24) | (resp[off + 1] << 16) | (resp[off + 2] << 8) | resp[off + 3];
  assert.equal(ttl, 30);

  // 3. Apple XML Plist Round-Trip
  const xml = buildPlistXml({
    MessageType: 'TokenUpdate',
    UDID: 'ABC-123',
    PushMagic: 'magic-xyz',
    Token: new Uint8Array([0xde, 0xad, 0xbe, 0xef]),
    Flag: true,
    List: ['a', 'b'],
  });
  const back = parsePlistXml(xml) as Record<string, unknown>;
  assert.equal(back.MessageType, 'TokenUpdate');
  assert.equal(back.UDID, 'ABC-123');
  assert.equal(back.Flag, true);
  assert.deepEqual(back.List, ['a', 'b']);
  assert.deepEqual(Array.from(back.Token as Uint8Array), [0xde, 0xad, 0xbe, 0xef]);

  // 4. MDM InstallApplication (adopt + actual install) + Managed App Configuration Plist Round-Trip
  const adoptCmd = parsePlistXml(
    buildInstallApplicationCommand('CMD-APP-ADOPT', 'https://example.com/app/manifest.plist', true),
  ) as Record<string, unknown>;
  const adoptInner = adoptCmd.Command as Record<string, unknown>;
  assert.equal(adoptInner.RequestType, 'InstallApplication');
  assert.equal(adoptInner.InstallAsManaged, true);
  assert.equal(adoptInner.ChangeManagementState, 'Managed');

  const appCmd = parsePlistXml(
    buildInstallApplicationCommand('CMD-APP-1', 'https://example.com/app/manifest.plist'),
  ) as Record<string, unknown>;
  assert.equal(appCmd.CommandUUID, 'CMD-APP-1');
  const appInner = appCmd.Command as Record<string, unknown>;
  assert.equal(appInner.RequestType, 'InstallApplication');
  assert.equal(appInner.ManifestURL, 'https://example.com/app/manifest.plist');
  assert.equal(appInner.ChangeManagementState, undefined);
  assert.equal(appInner.ManagementFlags, 0);

  const cfgCmd = parsePlistXml(
    buildAppConfigCommand('CMD-CFG-1', 'app.example.mobile', { server_url: 'https://edge.example.com' }),
  ) as Record<string, unknown>;
  assert.equal(cfgCmd.CommandUUID, 'CMD-CFG-1');
  const cfgInner = cfgCmd.Command as Record<string, unknown>;
  assert.equal(cfgInner.RequestType, 'Settings');
  const cfgItem = (cfgInner.Settings as Array<Record<string, unknown>>)[0];
  assert.equal(cfgItem.Item, 'ApplicationConfiguration');
  assert.equal(cfgItem.Identifier, 'app.example.mobile');
  assert.equal((cfgItem.Configuration as Record<string, unknown>).server_url, 'https://edge.example.com');

  // 5. SCHEMA_STATEMENTS matches worker/schema.sql verbatim (no table/index drift)
  const testDir = dirname(fileURLToPath(import.meta.url));
  const schemaSql = readFileSync(join(testDir, '../schema.sql'), 'utf8');
  const sqlObjects = Array.from(
    schemaSql.matchAll(/CREATE\s+(?:TABLE|INDEX)\s+IF\s+NOT\s+EXISTS\s+(\w+)/gi),
    (m) => m[1],
  );
  const bootstrapObjects = SCHEMA_STATEMENTS.flatMap((stmt) =>
    Array.from(stmt.matchAll(/CREATE\s+(?:TABLE|INDEX)\s+IF\s+NOT\s+EXISTS\s+(\w+)/gi), (m) => m[1]),
  );
  assert.deepEqual(bootstrapObjects, sqlObjects, 'SCHEMA_STATEMENTS must match schema.sql objects');

  // 6. Auto-schema bootstrap on fresh empty D1 + Full DNS-only Quick Start flow (no APNs/MDM CA)
  resetSchemaBootstrapCache();
  const mock = createMockD1();
  const quickEnv: Env = { DB: mock.db };
  const ctx = makeCtx();
  const baseUrl = 'https://no-escape-quickstart.workers.dev';

  // Dashboard HTML renders cleanly with No Escape branding
  const htmlRes = await worker.fetch(new Request(`${baseUrl}/`), quickEnv, ctx);
  assert.equal(htmlRes.status, 200);
  const htmlText = await htmlRes.text();
  assert.ok(htmlText.includes('<title>No Escape</title>'));
  assert.ok(htmlText.includes('class="brand-name">No Escape<'));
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

  const parseQueuedCmd = (cmdRow: Record<string, unknown>) => {
    const p = parsePlistXml(String(cmdRow.payload_plist)) as Record<string, unknown>;
    return p.Command as Record<string, unknown>;
  };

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

  console.log('ALL WORKER UNIT TESTS PASSED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
