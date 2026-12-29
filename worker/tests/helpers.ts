import { parsePlistXml } from '../src/plist.ts';

export function createMockD1() {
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
    if (/^ALTER TABLE \w+ ADD COLUMN/i.test(norm)) {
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
        android_packages_json: params[6],
        santa_rules_json: params[7],
        created_at: params[8],
        updated_at: params[9],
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
    if (/^SELECT .* FROM devices WHERE token_hex = \? AND LOWER\(platform\) = 'android'/i.test(norm)) {
      requireTable('devices');
      const tok = String(params[0]);
      const found = Array.from(devices.values()).find(
        (d) => String(d.token_hex) === tok && String(d.platform || '').toLowerCase() === 'android',
      );
      return { results: found ? [found] : [], success: true };
    }
    if (/^INSERT INTO devices \(udid, name, platform, token_hex, last_seen, android_meta_json\)/i.test(norm)) {
      requireTable('devices');
      const udid = String(params[0]);
      const prev = devices.get(udid) || {
        udid,
        name: '',
        platform: 'android',
        topic: '',
        token_hex: '',
        push_magic: '',
        last_seen: 0,
        last_policy_hash: '',
        last_base_hash: '',
        installed_apps_json: '[]',
        android_meta_json: '{}',
      };
      devices.set(udid, {
        ...prev,
        name: String(params[1]) !== '' ? params[1] : prev.name,
        platform: 'android',
        token_hex: String(params[2]) !== '' ? params[2] : prev.token_hex,
        last_seen: params[3],
        android_meta_json: params[4],
      });
      return { results: [], success: true };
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
        android_meta_json: '{}',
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
    if (/^UPDATE devices SET android_meta_json = \?, last_seen = \? WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[2]));
      if (row) {
        row.android_meta_json = params[0];
        row.last_seen = params[1];
      }
      return { results: [], success: true };
    }
    if (/^UPDATE devices SET android_meta_json = \? WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[1]));
      if (row) row.android_meta_json = params[0];
      return { results: [], success: true };
    }
    if (/^UPDATE devices SET name = \? WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      const row = devices.get(String(params[1]));
      if (row) row.name = params[0];
      return { results: [], success: true };
    }
    if (/^DELETE FROM devices WHERE udid = \?/i.test(norm)) {
      requireTable('devices');
      devices.delete(String(params[0]));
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

export function makeCtx(): ExecutionContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext;
}

export function buildDnsQuery(domain: string): Uint8Array {
  const parts = domain.split('.');
  const out: number[] = [0xab, 0xcd, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0];
  for (const p of parts) {
    out.push(p.length);
    for (let i = 0; i < p.length; i++) out.push(p.charCodeAt(i));
  }
  out.push(0, 0, 1, 0, 1);
  return new Uint8Array(out);
}

export function parseQueuedCmd(cmdRow: Record<string, unknown>): Record<string, unknown> {
  const p = parsePlistXml(String(cmdRow.payload_plist)) as Record<string, unknown>;
  return p.Command as Record<string, unknown>;
}
