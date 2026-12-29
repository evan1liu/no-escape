import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_STATEMENTS } from '../src/db.ts';
import { buildNxdomainResponse, clampResponseTtls, parseDnsQuestion } from '../src/doh.ts';
import { buildPlistXml, parsePlistXml } from '../src/plist.ts';
import {
  DEFAULT_SETTINGS,
  evaluatePolicy,
  shouldBlockDomain,
  verifyBlocklistEditAllowed,
} from '../src/policy.ts';
import { buildAppConfigCommand, buildInstallApplicationCommand } from '../src/profiles.ts';
import type { Blocklist, EffectiveState, Session } from '../src/types.ts';
import { buildDnsQuery } from './helpers.ts';

export function createSamplePolicyFixtures(): { lists: Blocklist[]; sessions: Session[] } {
  const lists: Blocklist[] = [
    {
      id: 'social',
      name: 'Social Feeds',
      description: '',
      domains: ['x.com', 'instagram.com'],
      url_patterns: ['youtube.com/shorts*'],
      ios_bundle_ids: ['com.burbn.instagram'],
      android_packages: ['com.instagram.android'],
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
      android_packages: [],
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

  return { lists, sessions };
}

export async function runCoreTests(): Promise<EffectiveState> {
  // 1. Unified Sessions + Editable Blocklists + Lock Invariants
  const { lists, sessions } = createSamplePolicyFixtures();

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
    {
      domains: ['instagram.com'],
      url_patterns: lists[0].url_patterns,
      ios_bundle_ids: lists[0].ios_bundle_ids,
      santa_rules: lists[0].santa_rules,
    },
    true,
    false,
  );
  assert.equal(removeAttempt.ok, false);
  if (!removeAttempt.ok) assert.equal(removeAttempt.status, 423);

  const addAttempt = verifyBlocklistEditAllowed(
    lists[0],
    {
      domains: ['x.com', 'instagram.com', 'tiktok.com'],
      url_patterns: lists[0].url_patterns,
      ios_bundle_ids: lists[0].ios_bundle_ids,
      santa_rules: lists[0].santa_rules,
    },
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

  return lockedEff;
}
