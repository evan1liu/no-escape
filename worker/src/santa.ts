import * as db from './db.ts';
import { evaluatePolicy } from './policy.ts';
import type { Env } from './types.ts';

async function readSantaJson(request: Request): Promise<Record<string, unknown>> {
  const enc = (request.headers.get('content-encoding') || '').toLowerCase();
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length === 0) return {};

  let text = '';
  try {
    if (enc.includes('gzip') || enc.includes('deflate')) {
      const algo = enc.includes('gzip') ? 'gzip' : 'deflate';
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream(algo));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(raw);
    }
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function handleSanta(
  request: Request,
  env: Env,
  host: string,
  action: string,
  machineId: string,
): Promise<Response> {
  if (action === 'preflight') {
    const req = await readSantaJson(request);
    const hostname = String(req.hostname || '');
    const version = String(req.santa_version || '');
    await db.recordEvent(env.DB, 'santa_sync', machineId, `preflight (${hostname}, ${version})`);
    return Response.json({
      client_mode: 'MONITOR',
      batch_size: 100,
      full_sync_interval: 60,
      clean_sync: true,
      enable_bundles: true,
      enable_transitive_rules: false,
      sync_type: 'CLEAN',
    });
  }

  if (action === 'eventupload') {
    const payload = await readSantaJson(request);
    const events = Array.isArray(payload.events) ? payload.events : [];
    for (const ev of events.slice(0, 15)) {
      if (!ev || typeof ev !== 'object') continue;
      const e = ev as Record<string, unknown>;
      const fileName = String(e.file_name || 'unknown');
      const decision = String(e.decision || 'EVENT');
      await db.recordEvent(env.DB, 'santa_block', machineId, `${decision}: ${fileName}`);
    }
    return Response.json({});
  }

  if (action === 'ruledownload') {
    const [settings, blocklists, sessions] = await Promise.all([
      db.loadSettings(env.DB),
      db.listBlocklists(env.DB),
      db.listSessions(env.DB),
    ]);
    const eff = await evaluatePolicy(new Date(), settings, blocklists, sessions, host);
    const rules = eff.blocked_santa_rules.map((r) => ({
      identifier: r.identifier,
      policy: 'BLOCKLIST',
      rule_type: r.rule_type.toUpperCase(),
      custom_msg:
        r.custom_msg || 'Blocked by Focus Fortress until your focus session ends.',
    }));

    // Santa's CLEAN sync skips wiping old BLOCKLIST rules if the returned array is empty;
    // emit one benign ALLOWLIST rule for Santa's own TeamID so clean syncs always purge cleanly.
    if (rules.length === 0 && settings.santa_team_id.trim()) {
      rules.push({
        identifier: settings.santa_team_id.trim(),
        policy: 'ALLOWLIST',
        rule_type: 'TEAMID',
        custom_msg: '',
      });
    }
    return Response.json({ rules });
  }

  if (action === 'postflight') {
    return Response.json({});
  }

  return new Response('unknown santa endpoint', { status: 404 });
}
