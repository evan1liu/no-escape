import { DEFAULT_SETTINGS, normalizeAndroidPackage, normalizeDomain } from './policy.ts';
import type {
  AndroidDeviceMeta,
  AppSettings,
  AuditEvent,
  Blocklist,
  DeviceRecord,
  MdmCommandRecord,
  SantaRuleSpec,
  Session,
  SessionKind,
} from './types.ts';

/**
 * Idempotent D1 schema matching `worker/schema.sql` verbatim.
 * Executed once per Worker isolate on cold start so fresh 1-click "Deploy to Cloudflare"
 * installs work immediately with zero manual SQL commands.
 */
export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS blocklists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  domains_json TEXT NOT NULL DEFAULT '[]',
  url_patterns_json TEXT NOT NULL DEFAULT '[]',
  ios_bundle_ids_json TEXT NOT NULL DEFAULT '[]',
  android_packages_json TEXT NOT NULL DEFAULT '[]',
  santa_rules_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
)`,
  `CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'recurring',
  blocklist_ids_json TEXT NOT NULL DEFAULT '[]',
  all_websites INTEGER NOT NULL DEFAULT 0,
  devices_json TEXT NOT NULL DEFAULT '["all"]',
  days_json TEXT NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]',
  start_hhmm TEXT NOT NULL DEFAULT '00:00',
  end_hhmm TEXT NOT NULL DEFAULT '24:00',
  starts_at INTEGER NOT NULL DEFAULT 0,
  ends_at INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
)`,
  `CREATE TABLE IF NOT EXISTS devices (
  udid TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'iOS',
  topic TEXT NOT NULL DEFAULT '',
  token_hex TEXT NOT NULL DEFAULT '',
  push_magic TEXT NOT NULL DEFAULT '',
  last_seen INTEGER NOT NULL DEFAULT 0,
  last_policy_hash TEXT NOT NULL DEFAULT '',
  last_base_hash TEXT NOT NULL DEFAULT '',
  installed_apps_json TEXT NOT NULL DEFAULT '[]',
  android_meta_json TEXT NOT NULL DEFAULT '{}'
)`,
  `CREATE TABLE IF NOT EXISTS mdm_commands (
  command_uuid TEXT PRIMARY KEY,
  udid TEXT NOT NULL,
  command_type TEXT NOT NULL,
  payload_plist TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at INTEGER NOT NULL,
  ack_at INTEGER,
  response_plist TEXT
)`,
  `CREATE INDEX IF NOT EXISTS idx_mdm_cmd_udid_status ON mdm_commands(udid, status, created_at)`,
  `CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  source TEXT NOT NULL,
  device TEXT NOT NULL,
  detail TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_events(id DESC)`,
];

const MIGRATION_STATEMENTS: readonly string[] = [
  `ALTER TABLE blocklists ADD COLUMN android_packages_json TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE devices ADD COLUMN android_meta_json TEXT NOT NULL DEFAULT '{}'`,
];

let schemaReady = false;
let schemaInFlight: Promise<void> | null = null;

export function resetSchemaBootstrapCache(): void {
  schemaReady = false;
  schemaInFlight = null;
}

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  if (!schemaInFlight) {
    schemaInFlight = (async () => {
      try {
        const stmts = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
        await db.batch(stmts);
        // Backfill new columns on existing deployments created before Android DPC support.
        for (const sql of MIGRATION_STATEMENTS) {
          try {
            await db.prepare(sql).run();
          } catch {
            // Column already exists on fresh or migrated databases.
          }
        }
        schemaReady = true;
      } finally {
        schemaInFlight = null;
      }
    })();
  }
  await schemaInFlight;
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function listBlocklists(db: D1Database): Promise<Blocklist[]> {
  const res = await db
    .prepare(
      'SELECT id, name, description, domains_json, url_patterns_json, ios_bundle_ids_json, android_packages_json, santa_rules_json, created_at, updated_at FROM blocklists ORDER BY name COLLATE NOCASE ASC',
    )
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ''),
    domains: safeJson<string[]>(String(r.domains_json || '[]'), []),
    url_patterns: safeJson<string[]>(String(r.url_patterns_json || '[]'), []),
    ios_bundle_ids: safeJson<string[]>(String(r.ios_bundle_ids_json || '[]'), []),
    android_packages: safeJson<string[]>(String(r.android_packages_json || '[]'), []),
    santa_rules: safeJson<SantaRuleSpec[]>(String(r.santa_rules_json || '[]'), []),
    created_at: Number(r.created_at || 0),
    updated_at: Number(r.updated_at || 0),
  }));
}

export async function getBlocklist(db: D1Database, id: string): Promise<Blocklist | null> {
  const r = await db
    .prepare(
      'SELECT id, name, description, domains_json, url_patterns_json, ios_bundle_ids_json, android_packages_json, santa_rules_json, created_at, updated_at FROM blocklists WHERE id = ?',
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ''),
    domains: safeJson<string[]>(String(r.domains_json || '[]'), []),
    url_patterns: safeJson<string[]>(String(r.url_patterns_json || '[]'), []),
    ios_bundle_ids: safeJson<string[]>(String(r.ios_bundle_ids_json || '[]'), []),
    android_packages: safeJson<string[]>(String(r.android_packages_json || '[]'), []),
    santa_rules: safeJson<SantaRuleSpec[]>(String(r.santa_rules_json || '[]'), []),
    created_at: Number(r.created_at || 0),
    updated_at: Number(r.updated_at || 0),
  };
}

export async function upsertBlocklist(db: D1Database, bl: Blocklist): Promise<void> {
  const dedup = (arr: string[]) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)));
  const doms = Array.from(new Set(bl.domains.map(normalizeDomain).filter(Boolean))).sort();
  const urls = dedup(bl.url_patterns).sort();
  const ios = dedup(bl.ios_bundle_ids).sort();
  const androidPkgs = Array.from(
    new Set((bl.android_packages || []).map(normalizeAndroidPackage).filter(Boolean)),
  ).sort();
  const santaSeen = new Set<string>();
  const santa: SantaRuleSpec[] = [];
  for (const r of bl.santa_rules) {
    const id = (r.identifier || '').trim();
    const rt = (r.rule_type || 'SIGNINGID').trim().toUpperCase();
    if (!id) continue;
    const k = `${rt}:${id}`;
    if (santaSeen.has(k)) continue;
    santaSeen.add(k);
    santa.push({ rule_type: rt, identifier: id, custom_msg: (r.custom_msg || '').trim() });
  }
  await db
    .prepare(
      `INSERT INTO blocklists (id, name, description, domains_json, url_patterns_json, ios_bundle_ids_json, android_packages_json, santa_rules_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         description = excluded.description,
         domains_json = excluded.domains_json,
         url_patterns_json = excluded.url_patterns_json,
         ios_bundle_ids_json = excluded.ios_bundle_ids_json,
         android_packages_json = excluded.android_packages_json,
         santa_rules_json = excluded.santa_rules_json,
         updated_at = excluded.updated_at`,
    )
    .bind(
      bl.id,
      bl.name.trim(),
      (bl.description || '').trim(),
      JSON.stringify(doms),
      JSON.stringify(urls),
      JSON.stringify(ios),
      JSON.stringify(androidPkgs),
      JSON.stringify(santa),
      bl.created_at,
      bl.updated_at,
    )
    .run();
}

export async function deleteBlocklist(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM blocklists WHERE id = ?').bind(id).run();
}

export async function listSessions(db: D1Database): Promise<Session[]> {
  const nowUnix = Math.floor(Date.now() / 1000);
  // Clean up expired instant sessions older than 24h to keep table tidy
  await db
    .prepare("DELETE FROM sessions WHERE kind = 'instant' AND ends_at > 0 AND ends_at < ?")
    .bind(nowUnix - 86400)
    .run();

  const res = await db
    .prepare(
      'SELECT id, name, kind, blocklist_ids_json, all_websites, devices_json, days_json, start_hhmm, end_hhmm, starts_at, ends_at, locked, enabled, created_at, updated_at FROM sessions ORDER BY created_at DESC',
    )
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    kind: (String(r.kind || 'recurring') as SessionKind),
    blocklist_ids: safeJson<string[]>(String(r.blocklist_ids_json || '[]'), []),
    all_websites: Number(r.all_websites || 0) !== 0,
    devices: safeJson<string[]>(String(r.devices_json || '["all"]'), ['all']),
    days: safeJson<string[]>(
      String(r.days_json || '["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]'),
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    ),
    start_hhmm: String(r.start_hhmm || '00:00'),
    end_hhmm: String(r.end_hhmm || '24:00'),
    starts_at: Number(r.starts_at || 0),
    ends_at: Number(r.ends_at || 0),
    locked: Number(r.locked ?? 1) !== 0,
    enabled: Number(r.enabled ?? 1) !== 0,
    created_at: Number(r.created_at || 0),
    updated_at: Number(r.updated_at || 0),
  }));
}

export async function getSession(db: D1Database, id: string): Promise<Session | null> {
  const all = await listSessions(db);
  return all.find((s) => s.id === id) || null;
}

export async function upsertSession(db: D1Database, s: Session): Promise<void> {
  await db
    .prepare(
      `INSERT INTO sessions (id, name, kind, blocklist_ids_json, all_websites, devices_json, days_json, start_hhmm, end_hhmm, starts_at, ends_at, locked, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         kind = excluded.kind,
         blocklist_ids_json = excluded.blocklist_ids_json,
         all_websites = excluded.all_websites,
         devices_json = excluded.devices_json,
         days_json = excluded.days_json,
         start_hhmm = excluded.start_hhmm,
         end_hhmm = excluded.end_hhmm,
         starts_at = excluded.starts_at,
         ends_at = excluded.ends_at,
         locked = excluded.locked,
         enabled = excluded.enabled,
         updated_at = excluded.updated_at`,
    )
    .bind(
      s.id,
      s.name.trim(),
      s.kind,
      JSON.stringify(Array.from(new Set(s.blocklist_ids))),
      s.all_websites ? 1 : 0,
      JSON.stringify(s.devices.length ? s.devices : ['all']),
      JSON.stringify(s.days.length ? s.days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
      s.start_hhmm,
      s.end_hhmm,
      s.starts_at,
      s.ends_at,
      s.locked ? 1 : 0,
      s.enabled ? 1 : 0,
      s.created_at,
      s.updated_at,
    )
    .run();
}

export async function deleteSession(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
}

export async function loadSettings(db: D1Database): Promise<AppSettings> {
  const res = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of res.results || []) {
    if (row.key in DEFAULT_SETTINGS) {
      merged[row.key] = safeJson(row.value, merged[row.key]);
    }
  }
  return merged as unknown as AppSettings;
}

export async function saveSettingsPatch(db: D1Database, patch: Partial<AppSettings>): Promise<AppSettings> {
  const stmts: D1PreparedStatement[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (k in DEFAULT_SETTINGS && v !== undefined) {
      stmts.push(
        db
          .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
          .bind(k, JSON.stringify(v)),
      );
    }
  }
  if (stmts.length > 0) await db.batch(stmts);
  return loadSettings(db);
}

export async function listDevices(db: D1Database): Promise<DeviceRecord[]> {
  const res = await db
    .prepare(
      'SELECT udid, name, platform, topic, token_hex, push_magic, last_seen, last_policy_hash, last_base_hash, installed_apps_json, android_meta_json FROM devices ORDER BY last_seen DESC',
    )
    .all<DeviceRecord>();
  return res.results || [];
}

export async function getDevice(db: D1Database, udid: string): Promise<DeviceRecord | null> {
  const r = await db
    .prepare(
      'SELECT udid, name, platform, topic, token_hex, push_magic, last_seen, last_policy_hash, last_base_hash, installed_apps_json, android_meta_json FROM devices WHERE udid = ?',
    )
    .bind(udid)
    .first<DeviceRecord>();
  return r || null;
}

export async function getDeviceByToken(db: D1Database, tokenHex: string): Promise<DeviceRecord | null> {
  const r = await db
    .prepare(
      "SELECT udid, name, platform, topic, token_hex, push_magic, last_seen, last_policy_hash, last_base_hash, installed_apps_json, android_meta_json FROM devices WHERE token_hex = ? AND LOWER(platform) = 'android'",
    )
    .bind(tokenHex)
    .first<DeviceRecord>();
  return r || null;
}

export async function upsertAndroidDevice(
  db: D1Database,
  udid: string,
  name: string,
  tokenHex: string,
  meta: AndroidDeviceMeta,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO devices (udid, name, platform, token_hex, last_seen, android_meta_json)
       VALUES (?, ?, 'android', ?, ?, ?)
       ON CONFLICT(udid) DO UPDATE SET
         name = CASE WHEN excluded.name != '' THEN excluded.name ELSE devices.name END,
         platform = 'android',
         token_hex = CASE WHEN excluded.token_hex != '' THEN excluded.token_hex ELSE devices.token_hex END,
         android_meta_json = excluded.android_meta_json`,
    )
    .bind(udid, name, tokenHex, now, JSON.stringify(meta))
    .run();
}

export async function updateAndroidDeviceMeta(
  db: D1Database,
  udid: string,
  meta: AndroidDeviceMeta,
  lastSeenSec?: number,
): Promise<void> {
  if (lastSeenSec !== undefined) {
    await db
      .prepare('UPDATE devices SET android_meta_json = ?, last_seen = ? WHERE udid = ?')
      .bind(JSON.stringify(meta), lastSeenSec, udid)
      .run();
  } else {
    await db
      .prepare('UPDATE devices SET android_meta_json = ? WHERE udid = ?')
      .bind(JSON.stringify(meta), udid)
      .run();
  }
}

export async function updateDeviceName(db: D1Database, udid: string, name: string): Promise<void> {
  await db.prepare('UPDATE devices SET name = ? WHERE udid = ?').bind(name, udid).run();
}

export async function deleteDevice(db: D1Database, udid: string): Promise<void> {
  await db.prepare('DELETE FROM devices WHERE udid = ?').bind(udid).run();
}

export async function upsertDeviceAuthenticate(
  db: D1Database,
  udid: string,
  name: string,
  platform: string,
  topic: string,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO devices (udid, name, platform, topic, last_seen)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(udid) DO UPDATE SET
         name = CASE WHEN excluded.name != '' THEN excluded.name ELSE devices.name END,
         platform = CASE WHEN excluded.platform != '' THEN excluded.platform ELSE devices.platform END,
         topic = CASE WHEN excluded.topic != '' THEN excluded.topic ELSE devices.topic END,
         last_seen = excluded.last_seen`,
    )
    .bind(udid, name, platform, topic, now)
    .run();
}

export async function upsertDeviceToken(
  db: D1Database,
  udid: string,
  topic: string,
  tokenHex: string,
  pushMagic: string,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO devices (udid, topic, token_hex, push_magic, last_seen)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(udid) DO UPDATE SET
         topic = excluded.topic,
         token_hex = excluded.token_hex,
         push_magic = excluded.push_magic,
         last_seen = excluded.last_seen`,
    )
    .bind(udid, topic, tokenHex, pushMagic, now)
    .run();
}

export async function updateDeviceHashes(
  db: D1Database,
  udid: string,
  policyHash?: string,
  baseHash?: string,
): Promise<void> {
  if (policyHash !== undefined) {
    await db.prepare('UPDATE devices SET last_policy_hash = ? WHERE udid = ?').bind(policyHash, udid).run();
  }
  if (baseHash !== undefined) {
    await db.prepare('UPDATE devices SET last_base_hash = ? WHERE udid = ?').bind(baseHash, udid).run();
  }
}

export async function updateDeviceInstalledApps(db: D1Database, udid: string, appsJson: string): Promise<void> {
  await db
    .prepare('UPDATE devices SET installed_apps_json = ?, last_seen = ? WHERE udid = ?')
    .bind(appsJson, Math.floor(Date.now() / 1000), udid)
    .run();
}

export async function queueMdmCommand(
  db: D1Database,
  udid: string,
  commandUuid: string,
  commandType: string,
  payloadPlist: string,
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO mdm_commands (command_uuid, udid, command_type, payload_plist, status, created_at) VALUES (?, ?, ?, ?, 'queued', ?)",
    )
    .bind(commandUuid, udid, commandType, payloadPlist, Math.floor(Date.now() / 1000))
    .run();
}

export async function countQueuedMdmCommands(db: D1Database, udid: string): Promise<number> {
  const r = await db
    .prepare("SELECT COUNT(*) AS cnt FROM mdm_commands WHERE udid = ? AND status = 'queued'")
    .bind(udid)
    .first<{ cnt: number }>();
  return Number(r?.cnt || 0);
}

export async function popNextMdmCommand(db: D1Database, udid: string): Promise<MdmCommandRecord | null> {
  const cmd = await db
    .prepare(
      "SELECT command_uuid, udid, command_type, payload_plist, status, created_at, ack_at, response_plist FROM mdm_commands WHERE udid = ? AND status = 'queued' ORDER BY created_at ASC LIMIT 1",
    )
    .bind(udid)
    .first<MdmCommandRecord>();
  if (!cmd) return null;
  await db
    .prepare("UPDATE mdm_commands SET status = 'sent' WHERE command_uuid = ?")
    .bind(cmd.command_uuid)
    .run();
  return cmd;
}

export async function ackMdmCommand(
  db: D1Database,
  commandUuid: string,
  status: string,
  responsePlist: string,
): Promise<void> {
  await db
    .prepare('UPDATE mdm_commands SET status = ?, ack_at = ?, response_plist = ? WHERE command_uuid = ?')
    .bind(status, Math.floor(Date.now() / 1000), responsePlist, commandUuid)
    .run();
}

export async function requeueNotNowCommand(
  db: D1Database,
  commandUuid: string,
  responsePlist: string,
): Promise<void> {
  await db
    .prepare("UPDATE mdm_commands SET status = 'queued', response_plist = ? WHERE command_uuid = ?")
    .bind(responsePlist, commandUuid)
    .run();
}

export async function recordEvent(
  db: D1Database,
  source: string,
  device: string,
  detail: string,
): Promise<void> {
  await db
    .prepare('INSERT INTO audit_events (ts, source, device, detail) VALUES (?, ?, ?, ?)')
    .bind(Math.floor(Date.now() / 1000), source, device, detail)
    .run();
}

export async function recentEvents(db: D1Database, limit = 30): Promise<AuditEvent[]> {
  const res = await db
    .prepare('SELECT id, ts, source, device, detail FROM audit_events ORDER BY id DESC LIMIT ?')
    .bind(limit)
    .all<AuditEvent>();
  return res.results || [];
}
