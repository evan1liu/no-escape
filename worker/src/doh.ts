import { isScheduledDomain, shouldBlockDomain } from './policy.ts';
import type { AppSettings, EffectiveState } from './types.ts';

export interface ParsedQuestion {
  qname: string;
  qtype: number;
  questionEnd: number;
}

function readQname(buf: Uint8Array, start: number): { qname: string; endPos: number } {
  const labels: string[] = [];
  let pos = start;
  let jumped = false;
  let endPos = start;
  let jumps = 0;

  while (true) {
    if (pos >= buf.length) throw new Error('unexpected EOF inside QNAME');
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) endPos = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) throw new Error('truncated compression pointer');
      if (!jumped) {
        endPos = pos + 2;
        jumped = true;
      }
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (ptr >= buf.length) throw new Error('compression pointer out of bounds');
      pos = ptr;
      jumps++;
      if (jumps > 16) throw new Error('DNS compression loop');
      continue;
    }
    if ((len & 0xc0) !== 0) throw new Error('invalid DNS label flags');
    pos += 1;
    if (pos + len > buf.length) throw new Error('DNS label exceeds buffer');
    let label = '';
    for (let i = 0; i < len; i++) label += String.fromCharCode(buf[pos + i]);
    labels.push(label.toLowerCase());
    pos += len;
  }

  return { qname: labels.join('.'), endPos };
}

export function parseDnsQuestion(buf: Uint8Array): ParsedQuestion {
  if (buf.length < 12) throw new Error('packet shorter than 12-byte header');
  const qdcount = (buf[4] << 8) | buf[5];
  if (qdcount < 1) throw new Error('DNS query has QDCOUNT=0');
  const { qname, endPos } = readQname(buf, 12);
  if (endPos + 4 > buf.length) throw new Error('truncated QTYPE/QCLASS');
  const qtype = (buf[endPos] << 8) | buf[endPos + 1];
  return { qname, qtype, questionEnd: endPos + 4 };
}

export function buildNxdomainResponse(req: Uint8Array, questionEnd: number): Uint8Array {
  const out = new Uint8Array(questionEnd);
  out[0] = req[0];
  out[1] = req[1];
  // QR=1, preserve OPCODE & RD; RA=1, RCODE=3 (NXDOMAIN)
  out[2] = 0x80 | (req[2] & 0x79);
  out[3] = 0x83;
  // QDCOUNT = 1, ANCOUNT = NSCOUNT = ARCOUNT = 0
  out[4] = 0;
  out[5] = 1;
  out[6] = 0;
  out[7] = 0;
  out[8] = 0;
  out[9] = 0;
  out[10] = 0;
  out[11] = 0;
  out.set(req.subarray(12, questionEnd), 12);
  return out;
}

function skipName(buf: Uint8Array, pos: number): number | null {
  let steps = 0;
  while (pos < buf.length && steps < 128) {
    const len = buf[pos];
    if (len === 0) return pos + 1;
    if ((len & 0xc0) === 0xc0) return pos + 2 <= buf.length ? pos + 2 : null;
    pos += 1 + len;
    steps++;
  }
  return null;
}

export function clampResponseTtls(buf: Uint8Array, maxTtl: number): void {
  if (buf.length < 12) return;
  const qdcount = (buf[4] << 8) | buf[5];
  const ancount = (buf[6] << 8) | buf[7];
  const nscount = (buf[8] << 8) | buf[9];

  let pos = 12;
  for (let i = 0; i < qdcount; i++) {
    const next = skipName(buf, pos);
    if (next === null || next + 4 > buf.length) return;
    pos = next + 4;
  }
  for (let i = 0; i < ancount + nscount; i++) {
    const after = skipName(buf, pos);
    if (after === null || after + 10 > buf.length) return;
    const rtype = (buf[after] << 8) | buf[after + 1];
    const ttlOff = after + 4;
    const rdlen = (buf[after + 8] << 8) | buf[after + 9];
    if (rtype !== 41) {
      const ttl =
        ((buf[ttlOff] << 24) | (buf[ttlOff + 1] << 16) | (buf[ttlOff + 2] << 8) | buf[ttlOff + 3]) >>>
        0;
      if (ttl > maxTtl) {
        buf[ttlOff] = (maxTtl >>> 24) & 0xff;
        buf[ttlOff + 1] = (maxTtl >>> 16) & 0xff;
        buf[ttlOff + 2] = (maxTtl >>> 8) & 0xff;
        buf[ttlOff + 3] = maxTtl & 0xff;
      }
    }
    pos = after + 10 + rdlen;
    if (pos > buf.length) return;
  }
}

export function decodeBase64Url(input: string): Uint8Array {
  let b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function forwardUpstream(settings: AppSettings, wire: Uint8Array): Promise<Uint8Array> {
  const candidates: string[] = [];
  if (settings.gateway_doh_url?.trim()) candidates.push(settings.gateway_doh_url.trim());
  if (settings.adult_shield_enabled) {
    candidates.push('https://doh.cleanbrowsing.org/doh/adult-filter/');
    candidates.push('https://family.cloudflare-dns.com/dns-query');
  }
  if (settings.upstream_doh?.trim()) candidates.push(settings.upstream_doh.trim());
  if (settings.upstream_doh_fallback?.trim()) candidates.push(settings.upstream_doh_fallback.trim());
  candidates.push('https://1.1.1.1/dns-query');

  const seen = new Set<string>();
  for (const url of candidates) {
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/dns-message',
          accept: 'application/dns-message',
        },
        body: wire,
      });
      if (r.ok) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length >= 12) return bytes;
      }
    } catch {
      // try fallback
    }
  }
  throw new Error('all upstream DoH resolvers failed');
}

export async function handleDohWire(
  wire: Uint8Array,
  device: string,
  settings: AppSettings,
  eff: EffectiveState,
  onBlock?: (domain: string) => void,
): Promise<Response> {
  let parsed: ParsedQuestion;
  try {
    parsed = parseDnsQuestion(wire);
  } catch {
    return new Response('malformed DNS message', { status: 400 });
  }

  if (shouldBlockDomain(eff, parsed.qname)) {
    if (onBlock) onBlock(parsed.qname);
    const nx = buildNxdomainResponse(wire, parsed.questionEnd);
    return new Response(nx, {
      status: 200,
      headers: {
        'content-type': 'application/dns-message',
        'cache-control': 'max-age=15',
      },
    });
  }

  let respWire: Uint8Array;
  try {
    respWire = await forwardUpstream(settings, wire);
  } catch {
    return new Response('upstream DNS failure', { status: 502 });
  }

  const ttlCap = isScheduledDomain(eff, parsed.qname)
    ? Math.max(10, settings.scheduled_domain_ttl_secs || 30)
    : 300;
  if (isScheduledDomain(eff, parsed.qname)) {
    clampResponseTtls(respWire, ttlCap);
  }

  return new Response(respWire, {
    status: 200,
    headers: {
      'content-type': 'application/dns-message',
      'cache-control': `max-age=${ttlCap}`,
    },
  });
}
