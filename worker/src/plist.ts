export type PlistValue =
  | string
  | number
  | boolean
  | Uint8Array
  | Date
  | PlistValue[]
  | { [key: string]: PlistValue };

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function u8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToU8(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function u8ToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function serializeNode(val: PlistValue, indent: string): string {
  if (typeof val === 'string') {
    return `${indent}<string>${escapeXml(val)}</string>`;
  }
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? `${indent}<integer>${val}</integer>`
      : `${indent}<real>${val}</real>`;
  }
  if (typeof val === 'boolean') {
    return val ? `${indent}<true/>` : `${indent}<false/>`;
  }
  if (val instanceof Uint8Array) {
    return `${indent}<data>${u8ToBase64(val)}</data>`;
  }
  if (val instanceof Date) {
    return `${indent}<date>${val.toISOString()}</date>`;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return `${indent}<array/>`;
    const inner = val.map((v) => serializeNode(v, indent + '\t')).join('\n');
    return `${indent}<array>\n${inner}\n${indent}</array>`;
  }
  const entries = Object.entries(val);
  if (entries.length === 0) return `${indent}<dict/>`;
  const inner = entries
    .map(([k, v]) => `${indent}\t<key>${escapeXml(k)}</key>\n${serializeNode(v, indent + '\t')}`)
    .join('\n');
  return `${indent}<dict>\n${inner}\n${indent}</dict>`;
}

export function buildPlistXml(root: PlistValue): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    '<plist version="1.0">\n' +
    serializeNode(root, '') +
    '\n</plist>\n'
  );
}

/** Minimal spec-accurate Apple XML plist parser (supports dict, array, string, integer, real, true, false, data, date). */
export function parsePlistXml(xml: string): PlistValue {
  // Strip XML declaration, DOCTYPE, comments
  const cleaned = xml
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const plistStart = cleaned.search(/<plist\b[^>]*>/i);
  let pos = plistStart >= 0 ? cleaned.indexOf('>', plistStart) + 1 : 0;

  function skipWs() {
    while (pos < cleaned.length && /\s/.test(cleaned[pos])) pos++;
  }

  function readTag(): { name: string; closing: boolean; selfClosing: boolean } | null {
    skipWs();
    if (pos >= cleaned.length || cleaned[pos] !== '<') return null;
    const end = cleaned.indexOf('>', pos);
    if (end < 0) return null;
    const raw = cleaned.slice(pos + 1, end).trim();
    pos = end + 1;
    const closing = raw.startsWith('/');
    const selfClosing = !closing && raw.endsWith('/');
    const body = (closing ? raw.slice(1) : selfClosing ? raw.slice(0, -1) : raw).trim();
    const name = body.split(/\s+/)[0].toLowerCase();
    return { name, closing, selfClosing };
  }

  function readTextUntilClose(tagName: string): string {
    const closeTag = `</${tagName}>`;
    const idx = cleaned.toLowerCase().indexOf(closeTag, pos);
    if (idx < 0) throw new Error(`unclosed <${tagName}>`);
    const text = cleaned.slice(pos, idx);
    pos = idx + closeTag.length;
    return text;
  }

  function parseValue(): PlistValue {
    const tag = readTag();
    if (!tag || tag.closing) throw new Error('unexpected plist token');
    switch (tag.name) {
      case 'true':
        return true;
      case 'false':
        return false;
      case 'string':
        return tag.selfClosing ? '' : unescapeXml(readTextUntilClose('string'));
      case 'integer':
        return tag.selfClosing ? 0 : parseInt(readTextUntilClose('integer').trim(), 10);
      case 'real':
        return tag.selfClosing ? 0 : parseFloat(readTextUntilClose('real').trim());
      case 'date':
        return tag.selfClosing ? new Date(0) : new Date(readTextUntilClose('date').trim());
      case 'data':
        return tag.selfClosing ? new Uint8Array(0) : base64ToU8(readTextUntilClose('data'));
      case 'array': {
        if (tag.selfClosing) return [];
        const arr: PlistValue[] = [];
        while (true) {
          skipWs();
          if (cleaned.slice(pos, pos + 8).toLowerCase() === '</array>') {
            pos += 8;
            break;
          }
          arr.push(parseValue());
        }
        return arr;
      }
      case 'dict': {
        if (tag.selfClosing) return {};
        const obj: { [key: string]: PlistValue } = {};
        while (true) {
          skipWs();
          if (cleaned.slice(pos, pos + 7).toLowerCase() === '</dict>') {
            pos += 7;
            break;
          }
          const kTag = readTag();
          if (!kTag || kTag.name !== 'key') throw new Error('expected <key> in plist dict');
          const key = kTag.selfClosing ? '' : unescapeXml(readTextUntilClose('key'));
          obj[key] = parseValue();
        }
        return obj;
      }
      default:
        throw new Error(`unsupported plist tag <${tag.name}>`);
    }
  }

  return parseValue();
}
