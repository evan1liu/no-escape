import { sha256Hex } from './crypto.ts';
import type {
  ActiveSessionInfo,
  AppSettings,
  Blocklist,
  EffectiveState,
  SantaRuleSpec,
  Session,
} from './types.ts';

export const DEFAULT_INFRA_ALLOW_DOMAINS: string[] = [
  'push.apple.com',
  'courier.push.apple.com',
  'push-apple.com.akadns.net',
  'time.apple.com',
  'time-ios.apple.com',
  'time.g.aaplimg.com',
  'time-ios.g.aaplimg.com',
  'ocsp.apple.com',
  'ocsp2.apple.com',
  'ocsp.g.aaplimg.com',
  'ocsp2.g.aaplimg.com',
  'certs.apple.com',
  'certs.g.aaplimg.com',
  'valid.apple.com',
  'crl.apple.com',
  'albert.apple.com',
  'gs.apple.com',
  'gdmf.apple.com',
  'mesu.apple.com',
  'configuration.apple.com',
  'deviceenrollment.apple.com',
  'mdmenrollment.apple.com',
  'iprofiles.apple.com',
  'identity.apple.com',
  'gsa.apple.com',
  'idmsa.apple.com',
  'setup.icloud.com',
  'fmipmobile.icloud.com',
  'ppq.apple.com',
  'captive.apple.com',
  'updates.cdn-apple.com',
  'swcdn.apple.com',
  'appldnld.apple.com',
  'static.ips.apple.com',
  'apple-dns.net',
  'api.drand.sh',
  'drand.cloudflare.com',
  'iroh.network',
  'iroh.link',
  'n0.computer',
];

export const DEFAULT_SETTINGS: AppSettings = {
  server_hostname: '',
  timezone: 'America/Chicago',
  upstream_doh: 'https://1.1.1.1/dns-query',
  upstream_doh_fallback: 'https://1.0.0.1/dns-query',
  gateway_doh_url: '',
  android_private_dns_host: '',
  android_apk_url: 'https://github.com/evan1liu/no-escape/releases/latest/download/no-escape-dpc-release.apk',
  scheduled_domain_ttl_secs: 30,
  append_only_mode: false,
  adult_shield_enabled: false,
  adult_ios_filter: true,
  adult_safesearch: true,
  adult_no_incognito: true,
  adult_safari_filter: true,
  adult_safari_deny_urls: [],
  browser_extension_id: '',
  browser_extension_version: '1.0.0',
  santa_team_id: 'ZMCG7MLDV9',
  santa_extension_bundle_id: 'com.northpolesec.santa.daemon',
  hive_loopback_vpn_enabled: true,
  infra_allow_domains: DEFAULT_INFRA_ALLOW_DOMAINS,
  anti_bypass_domains: [
    'mask.icloud.com',
    'mask-h2.icloud.com',
    'use-application-dns.net',
  ],
  anti_bypass_url_patterns: [],
  anti_bypass_ios_bundles: [],
  anti_bypass_android_packages: [],
  anti_bypass_santa_rules: [],
  managed_app_feeds: [],
  managed_app_feeds_checked_at: 0,
};

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^\*\./, '')
    .replace(/^\.+|\.+$/g, '');
}

export function normalizeAndroidPackage(raw: string): string {
  return raw.trim();
}

export function sessionAppliesToDevice(session: Session, deviceId: string, platform: string): boolean {
  if (!Array.isArray(session.devices) || session.devices.length === 0) return true;
  const plat = platform.trim().toLowerCase();
  const id = deviceId.trim().toLowerCase();
  for (const target of session.devices) {
    const t = String(target || '').trim().toLowerCase();
    if (!t || t === 'all' || t === plat || t === id) return true;
  }
  return false;
}

export function domainMatches(qname: string, rule: string): boolean {
  const q = normalizeDomain(qname);
  const r = normalizeDomain(rule);
  if (!q || !r) return false;
  return q === r || q.endsWith('.' + r);
}

export function parseHhmm(hhmm: string): number {
  const trimmed = hhmm.trim();
  if (trimmed === '24:00') return 1440;
  const m = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return Math.max(0, Math.min(1440, h * 60 + min));
}

export function getLocalClock(now: Date, timeZone: string): {
  weekday: number;
  minuteOfDay: number;
  formatted: string;
} {
  let tz = timeZone || 'America/Chicago';
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    tz = 'UTC';
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  }
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const wd = WEEKDAY_MAP[(map.weekday || 'sun').toLowerCase().slice(0, 3)] ?? 0;
  const hour = Number(map.hour || '0') % 24;
  const minute = Number(map.minute || '0');
  const formatted = `${map.weekday} ${map.year}-${map.month}-${map.day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} (${tz})`;
  return { weekday: wd, minuteOfDay: hour * 60 + minute, formatted };
}

export function isRecurringActive(
  session: Session,
  weekday: number,
  minuteOfDay: number,
): { active: boolean; remainingMinutes: number | null } {
  const days = new Set(
    session.days.map((d) => WEEKDAY_MAP[d.toLowerCase().slice(0, 3)]).filter((v) => v !== undefined),
  );
  if (days.size === 0) return { active: false, remainingMinutes: null };

  const start = parseHhmm(session.start_hhmm);
  const end = parseHhmm(session.end_hhmm);

  // Full 24h day (00:00 -> 24:00 or start == end)
  if ((start === 0 && end === 1440) || start === end) {
    if (!days.has(weekday)) return { active: false, remainingMinutes: null };
    return { active: true, remainingMinutes: 1440 - minuteOfDay };
  }

  // Same-day range: e.g. 06:00 -> 12:00
  if (start < end) {
    if (days.has(weekday) && minuteOfDay >= start && minuteOfDay < end) {
      return { active: true, remainingMinutes: end - minuteOfDay };
    }
    return { active: false, remainingMinutes: null };
  }

  // Overnight wrap: e.g. 19:00 -> 16:00 (starts today at 19:00, ends tomorrow at 16:00)
  const prevDay = (weekday + 6) % 7;
  if (days.has(weekday) && minuteOfDay >= start) {
    return { active: true, remainingMinutes: 1440 - minuteOfDay + end };
  }
  if (days.has(prevDay) && minuteOfDay < end) {
    return { active: true, remainingMinutes: end - minuteOfDay };
  }
  return { active: false, remainingMinutes: null };
}

export function isSessionActiveAt(
  session: Session,
  nowUnix: number,
  weekday: number,
  minuteOfDay: number,
): { active: boolean; remainingMinutes: number | null; endsAtIso: string | null; endsAtMs: number | null } {
  if (!session.enabled) {
    return { active: false, remainingMinutes: null, endsAtIso: null, endsAtMs: null };
  }
  if (session.kind === 'permanent') {
    return { active: true, remainingMinutes: null, endsAtIso: null, endsAtMs: null };
  }
  if (session.kind === 'instant') {
    if (nowUnix >= session.starts_at && nowUnix < session.ends_at) {
      const rem = Math.max(1, Math.ceil((session.ends_at - nowUnix) / 60));
      const endsAtMs = session.ends_at * 1000;
      return {
        active: true,
        remainingMinutes: rem,
        endsAtIso: new Date(endsAtMs).toISOString(),
        endsAtMs,
      };
    }
    return { active: false, remainingMinutes: null, endsAtIso: null, endsAtMs: null };
  }
  const rec = isRecurringActive(session, weekday, minuteOfDay);
  if (!rec.active) return { active: false, remainingMinutes: null, endsAtIso: null, endsAtMs: null };
  const endsAtMs = rec.remainingMinutes !== null ? (nowUnix + rec.remainingMinutes * 60) * 1000 : null;
  const endsAtIso = endsAtMs !== null ? new Date(endsAtMs).toISOString() : null;
  return { active: true, remainingMinutes: rec.remainingMinutes, endsAtIso, endsAtMs };
}

function findNextTransition(
  sessions: Session[],
  now: Date,
  timeZone: string,
): { label: string | null; minutes: number | null } {
  const nowUnix = Math.floor(now.getTime() / 1000);
  const startClock = getLocalClock(now, timeZone);
  const currentKey = sessions
    .filter((s) => isSessionActiveAt(s, nowUnix, startClock.weekday, startClock.minuteOfDay).active)
    .map((s) => s.id)
    .sort()
    .join(',');

  // Scan forward in 1-minute steps up to 48 hours (fast in-memory check)
  for (let m = 1; m <= 2880; m++) {
    const t = new Date(now.getTime() + m * 60_000);
    const tUnix = nowUnix + m * 60;
    const c = getLocalClock(t, timeZone);
    const k = sessions
      .filter((s) => isSessionActiveAt(s, tUnix, c.weekday, c.minuteOfDay).active)
      .map((s) => s.id)
      .sort()
      .join(',');
    if (k !== currentKey) {
      const hh = String(Math.floor(c.minuteOfDay / 60)).padStart(2, '0');
      const mm = String(c.minuteOfDay % 60).padStart(2, '0');
      return { label: `${DAY_NAMES[c.weekday]} ${hh}:${mm}`, minutes: m };
    }
  }
  return { label: null, minutes: null };
}

export async function evaluatePolicy(
  now: Date,
  settings: AppSettings,
  blocklists: Blocklist[],
  sessions: Session[],
  serverHostname: string,
): Promise<EffectiveState> {
  const nowUnix = Math.floor(now.getTime() / 1000);
  const clock = getLocalClock(now, settings.timezone);

  const blById = new Map<string, Blocklist>();
  for (const b of blocklists) blById.set(b.id, b);

  const activeSessions: ActiveSessionInfo[] = [];
  const lockedSessionIds = new Set<string>();
  const lockedBlocklistIds = new Set<string>();
  const blockedDomains = new Set<string>();
  const blockedUrlPatterns = new Set<string>();
  const blockedIosBundles = new Set<string>();
  const blockedAndroidPackages = new Set<string>();
  const blockedSantaMap = new Map<string, SantaRuleSpec>();
  const allScheduledDomains = new Set<string>();
  let allWebsitesBlocked = false;

  // Collect every domain referenced by any enabled session for 30s TTL clamping
  for (const s of sessions) {
    if (!s.enabled) continue;
    for (const bid of s.blocklist_ids) {
      const bl = blById.get(bid);
      if (!bl) continue;
      for (const d of bl.domains) {
        const nd = normalizeDomain(d);
        if (nd) allScheduledDomains.add(nd);
      }
    }
  }

  // Evaluate active sessions
  for (const s of sessions) {
    const res = isSessionActiveAt(s, nowUnix, clock.weekday, clock.minuteOfDay);
    if (!res.active) continue;
    activeSessions.push({
      id: s.id,
      name: s.name,
      kind: s.kind,
      locked: s.locked,
      all_websites: s.all_websites,
      blocklist_ids: s.blocklist_ids,
      ends_at_iso: res.endsAtIso,
      ends_at_ms: res.endsAtMs,
      remaining_minutes: res.remainingMinutes,
    });
    if (s.locked) {
      lockedSessionIds.add(s.id);
      for (const bid of s.blocklist_ids) lockedBlocklistIds.add(bid);
    }
    if (s.all_websites) allWebsitesBlocked = true;

    for (const bid of s.blocklist_ids) {
      const bl = blById.get(bid);
      if (!bl) continue;
      for (const d of bl.domains) {
        const nd = normalizeDomain(d);
        if (nd) blockedDomains.add(nd);
      }
      for (const u of bl.url_patterns) {
        const nu = u.trim();
        if (nu) blockedUrlPatterns.add(nu);
      }
      for (const b of bl.ios_bundle_ids) {
        const nb = b.trim();
        if (nb) blockedIosBundles.add(nb);
      }
      for (const pkg of bl.android_packages || []) {
        const np = normalizeAndroidPackage(pkg);
        if (np) blockedAndroidPackages.add(np);
      }
      for (const r of bl.santa_rules) {
        if (!r.identifier?.trim()) continue;
        const key = `${r.rule_type.toUpperCase()}:${r.identifier.trim()}`;
        blockedSantaMap.set(key, {
          rule_type: r.rule_type.toUpperCase(),
          identifier: r.identifier.trim(),
          custom_msg: r.custom_msg || '',
        });
      }
    }
  }

  // Add anti-bypass baselines only when Adult Shield is enabled or any session is active
  if (settings.adult_shield_enabled || activeSessions.length > 0) {
    for (const d of settings.anti_bypass_domains) {
      const nd = normalizeDomain(d);
      if (nd) blockedDomains.add(nd);
    }
    for (const u of settings.anti_bypass_url_patterns) {
      if (u.trim()) blockedUrlPatterns.add(u.trim());
    }
    for (const b of settings.anti_bypass_ios_bundles) {
      if (b.trim()) blockedIosBundles.add(b.trim());
    }
    for (const pkg of settings.anti_bypass_android_packages || []) {
      const np = normalizeAndroidPackage(pkg);
      if (np) blockedAndroidPackages.add(np);
    }
    for (const r of settings.anti_bypass_santa_rules) {
      if (!r.identifier?.trim()) continue;
      const key = `${r.rule_type.toUpperCase()}:${r.identifier.trim()}`;
      blockedSantaMap.set(key, {
        rule_type: r.rule_type.toUpperCase(),
        identifier: r.identifier.trim(),
        custom_msg: r.custom_msg || '',
      });
    }
  }

  const infraAllow = new Set<string>(settings.infra_allow_domains.map(normalizeDomain).filter(Boolean));
  if (serverHostname) infraAllow.add(normalizeDomain(serverHostname));

  const sortedDomains = Array.from(blockedDomains).sort();
  const sortedUrls = Array.from(blockedUrlPatterns).sort();
  const sortedIos = Array.from(blockedIosBundles).sort();
  const sortedAndroid = Array.from(blockedAndroidPackages).sort();
  const sortedSanta = Array.from(blockedSantaMap.values()).sort((a, b) =>
    `${a.rule_type}:${a.identifier}`.localeCompare(`${b.rule_type}:${b.identifier}`),
  );

  const iosPolicyHash = await sha256Hex(sortedIos.join('\n') + '\n');
  const androidPolicyHash = await sha256Hex(sortedAndroid.join('\n') + '\n');
  const santaPolicyHash = await sha256Hex(
    sortedSanta.map((r) => `${r.rule_type}:${r.identifier}`).join('\n') + '\n',
  );
  const overallPolicyHash = await sha256Hex(
    [
      `all=${allWebsitesBlocked ? 1 : 0}`,
      `adult=${settings.adult_shield_enabled ? 1 : 0}`,
      `ext=${settings.browser_extension_id}`,
      'DOMAINS',
      ...sortedDomains,
      'URLS',
      ...sortedUrls,
      'IOS',
      ...sortedIos,
      'ANDROID',
      ...sortedAndroid,
      'SANTA',
      ...sortedSanta.map((r) => `${r.rule_type}:${r.identifier}`),
    ].join('\n'),
  );

  const nextT = findNextTransition(sessions, now, settings.timezone);

  return {
    evaluated_at_iso: now.toISOString(),
    local_time_str: clock.formatted,
    timezone: settings.timezone,
    active_sessions: activeSessions,
    locked_session_ids: Array.from(lockedSessionIds).sort(),
    locked_blocklist_ids: Array.from(lockedBlocklistIds).sort(),
    all_websites_blocked: allWebsitesBlocked,
    blocked_domains: sortedDomains,
    blocked_url_patterns: sortedUrls,
    blocked_ios_bundle_ids: sortedIos,
    blocked_android_packages: sortedAndroid,
    blocked_santa_rules: sortedSanta,
    all_scheduled_domains: Array.from(allScheduledDomains).sort(),
    infra_allow_domains: Array.from(infraAllow).sort(),
    next_transition_local: nextT.label,
    next_transition_in_minutes: nextT.minutes,
    ios_policy_hash: iosPolicyHash,
    android_policy_hash: androidPolicyHash,
    santa_policy_hash: santaPolicyHash,
    overall_policy_hash: overallPolicyHash,
  };
}

export function shouldBlockDomain(eff: EffectiveState, qname: string): boolean {
  const norm = normalizeDomain(qname);
  if (!norm) return false;
  for (const allow of eff.infra_allow_domains) {
    if (domainMatches(norm, allow)) return false;
  }
  if (eff.all_websites_blocked) return true;
  for (const blocked of eff.blocked_domains) {
    if (domainMatches(norm, blocked)) return true;
  }
  return false;
}

export function isScheduledDomain(eff: EffectiveState, qname: string): boolean {
  const norm = normalizeDomain(qname);
  for (const d of eff.all_scheduled_domains) {
    if (domainMatches(norm, d)) return true;
  }
  return false;
}

/**
 * Pure invariant check: when a blocklist is enforced by an active locked session,
 * adding items is allowed (tightening) while removing existing items is rejected (423 Locked).
 */
export function verifyBlocklistEditAllowed(
  existing: Blocklist,
  next: {
    domains: string[];
    url_patterns: string[];
    ios_bundle_ids: string[];
    android_packages?: string[];
    santa_rules: SantaRuleSpec[];
  },
  isLocked: boolean,
  appendOnlyMode: boolean,
): { ok: true } | { ok: false; status: number; reason: string } {
  if (!isLocked && !appendOnlyMode) return { ok: true };

  const nextDom = new Set(next.domains.map(normalizeDomain).filter(Boolean));
  for (const d of existing.domains.map(normalizeDomain).filter(Boolean)) {
    if (!nextDom.has(d)) {
      return {
        ok: false,
        status: appendOnlyMode ? 403 : 423,
        reason: `Cannot remove domain '${d}' while this blocklist is enforced by a locked session.`,
      };
    }
  }

  const nextUrl = new Set(next.url_patterns.map((s) => s.trim()).filter(Boolean));
  for (const u of existing.url_patterns.map((s) => s.trim()).filter(Boolean)) {
    if (!nextUrl.has(u)) {
      return {
        ok: false,
        status: appendOnlyMode ? 403 : 423,
        reason: `Cannot remove URL pattern '${u}' while this blocklist is enforced by a locked session.`,
      };
    }
  }

  const nextIos = new Set(next.ios_bundle_ids.map((s) => s.trim()).filter(Boolean));
  for (const b of existing.ios_bundle_ids.map((s) => s.trim()).filter(Boolean)) {
    if (!nextIos.has(b)) {
      return {
        ok: false,
        status: appendOnlyMode ? 403 : 423,
        reason: `Cannot remove iOS app '${b}' while this blocklist is enforced by a locked session.`,
      };
    }
  }

  const nextAndroid = new Set(
    (next.android_packages ?? existing.android_packages ?? []).map(normalizeAndroidPackage).filter(Boolean),
  );
  for (const pkg of (existing.android_packages || []).map(normalizeAndroidPackage).filter(Boolean)) {
    if (!nextAndroid.has(pkg)) {
      return {
        ok: false,
        status: appendOnlyMode ? 403 : 423,
        reason: `Cannot remove Android app '${pkg}' while this blocklist is enforced by a locked session.`,
      };
    }
  }

  const nextSanta = new Set(
    next.santa_rules
      .filter((r) => r.identifier?.trim())
      .map((r) => `${r.rule_type.toUpperCase()}:${r.identifier.trim()}`),
  );
  for (const r of existing.santa_rules) {
    const key = `${r.rule_type.toUpperCase()}:${r.identifier.trim()}`;
    if (r.identifier?.trim() && !nextSanta.has(key)) {
      return {
        ok: false,
        status: appendOnlyMode ? 403 : 423,
        reason: `Cannot remove Mac app rule '${key}' while this blocklist is enforced by a locked session.`,
      };
    }
  }

  return { ok: true };
}
