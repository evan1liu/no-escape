#!/usr/bin/env node
/**
 * Deterministic dark-mode regression guard for the No Escape site and Worker dashboard.
 *
 * Enforces:
 * 1. Native dark-mode HTML shells declare `<meta name="color-scheme" content="dark">`
 *    and `<meta name="darkreader-lock">` so Safari/Chrome dark-mode extensions never
 *    invert dark surfaces or inline SVG fills into bright white rectangles.
 * 2. Core stylesheets declare `color-scheme: dark`.
 * 3. No inline `<svg>` diagram `<rect>` uses bright-white fills or undefined `var(--...)` tokens.
 * 4. Every `var(--token)` referenced across `site/src/` and `worker/src/ui/` either maps to
 *    a defined custom property or carries an explicit fallback value.
 * 5. Core dark-mode foreground tokens satisfy WCAG 2.1 contrast thresholds (>= 7:1 primary,
 *    >= 4.5:1 secondary and muted) on dark surface tokens.
 * 6. `ArchitectureDiagram.svelte` cards declare explicit dark surface fallbacks.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(__dirname, '..');
const repoDir = path.resolve(siteDir, '..');

const errors = [];

function fail(msg) {
	errors.push(msg);
}

function walk(dir, exts, out = []) {
	if (!fs.existsSync(dir)) return out;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walk(full, exts, out);
		} else if (exts.some((ext) => entry.name.endsWith(ext))) {
			out.push(full);
		}
	}
	return out;
}

function parseHexColor(hex) {
	const clean = hex.trim().replace(/^#/, '');
	if (clean.length === 3) {
		return clean.split('').map((c) => parseInt(c + c, 16));
	}
	if (clean.length === 6) {
		return [
			parseInt(clean.slice(0, 2), 16),
			parseInt(clean.slice(2, 4), 16),
			parseInt(clean.slice(4, 6), 16)
		];
	}
	return null;
}

function relativeLuminance(rgb) {
	const [r, g, b] = rgb.map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
	const a = parseHexColor(hexA);
	const b = parseHexColor(hexB);
	if (!a || !b) return 0;
	const la = relativeLuminance(a);
	const lb = relativeLuminance(b);
	const [lighter, darker] = la >= lb ? [la, lb] : [lb, la];
	return (lighter + 0.05) / (darker + 0.05);
}

function extractTokens(cssText) {
	const tokens = new Map();
	const re = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g;
	let m;
	while ((m = re.exec(cssText)) !== null) {
		tokens.set(m[1], m[2].trim());
	}
	return tokens;
}

function checkVarReferences(filePath, content, definedTokens) {
	const rel = path.relative(repoDir, filePath);
	const re = /var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g;
	let m;
	while ((m = re.exec(content)) !== null) {
		const token = m[1];
		const fallback = m[2]?.trim();
		if (!definedTokens.has(token) && !fallback) {
			fail(`${rel}: undefined CSS token var(${token}) without fallback`);
		}
	}
}

// 1. HTML dark-mode opt-out meta tags
const htmlShells = [
	path.join(siteDir, 'src/app.html'),
	path.join(repoDir, 'worker/src/ui/index.ts')
];

for (const file of htmlShells) {
	if (!fs.existsSync(file)) continue;
	const rel = path.relative(repoDir, file);
	const text = fs.readFileSync(file, 'utf8');
	if (!/<meta\s+name=["']color-scheme["']\s+content=["']dark["']\s*\/?>/i.test(text)) {
		fail(`${rel}: missing <meta name="color-scheme" content="dark" />`);
	}
	if (!/<meta\s+name=["']darkreader-lock["']\s*\/?>/i.test(text)) {
		fail(`${rel}: missing <meta name="darkreader-lock" /> (prevents dark-mode extension SVG inversion)`);
	}
}

// 2. Core stylesheets declare color-scheme: dark & valid tokens
const appCssPath = path.join(siteDir, 'src/app.css');
const appCss = fs.readFileSync(appCssPath, 'utf8');
if (!/color-scheme\s*:\s*dark\b/.test(appCss)) {
	fail('site/src/app.css: missing color-scheme: dark');
}
const siteTokens = extractTokens(appCss);

const workerStylesPath = path.join(repoDir, 'worker/src/ui/styles.ts');
const workerTokens = new Map();
if (fs.existsSync(workerStylesPath)) {
	const workerCss = fs.readFileSync(workerStylesPath, 'utf8');
	if (!/color-scheme\s*:\s*dark\b/.test(workerCss)) {
		fail('worker/src/ui/styles.ts: missing color-scheme: dark');
	}
	for (const [k, v] of extractTokens(workerCss)) workerTokens.set(k, v);
	checkVarReferences(workerStylesPath, workerCss, workerTokens);
}

// 3. Audit all Svelte components & CSS in site/src
const siteFiles = walk(path.join(siteDir, 'src'), ['.svelte', '.css']);
for (const file of siteFiles) {
	const rel = path.relative(repoDir, file);
	const text = fs.readFileSync(file, 'utf8');
	checkVarReferences(file, text, siteTokens);

	// Skip BrandMark.svelte (owned brand mark icon <= 32px)
	if (path.basename(file) === 'BrandMark.svelte') continue;

	// Scan inline <svg> blocks for bright-white <rect> fills or unguarded dark hex diagram blocks
	const svgBlocks = text.match(/<svg[\s\S]*?<\/svg>/gi) || [];
	for (const svg of svgBlocks) {
		const rectTags = svg.match(/<rect\b[^>]*>/gi) || [];
		for (const rect of rectTags) {
			const fillMatch = rect.match(/\bfill\s*=\s*["']([^"']+)["']/i);
			if (!fillMatch) continue;
			const fill = fillMatch[1].trim();
			const lower = fill.toLowerCase();
			if (lower === 'white' || lower === '#fff' || lower === '#ffffff') {
				fail(`${rel}: inline SVG <rect> uses bright-white fill="${fill}" on dark-mode page`);
				continue;
			}
			const rgb = parseHexColor(fill);
			if (rgb && relativeLuminance(rgb) > 0.5) {
				fail(`${rel}: inline SVG <rect> uses light fill="${fill}" (luminance ${relativeLuminance(rgb).toFixed(2)}) on dark-mode page`);
			}
			const varMatch = fill.match(/^var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/);
			if (varMatch && !siteTokens.has(varMatch[1]) && !varMatch[2]) {
				fail(`${rel}: inline SVG <rect> uses undefined token fill="${fill}"`);
			}
		}
	}
}

// 4. WCAG 2.1 contrast check on site dark-mode tokens
const surfaces = ['--bg', '--surface', '--surface-2'];
const requiredContrast = [
	['--fg', 7.0],
	['--fg-secondary', 4.5],
	['--fg-muted', 4.5]
];

for (const surfKey of surfaces) {
	const surfHex = siteTokens.get(surfKey);
	if (!surfHex || !parseHexColor(surfHex)) {
		fail(`site/src/app.css: token ${surfKey} must be a dark hex color`);
		continue;
	}
	if (relativeLuminance(parseHexColor(surfHex)) > 0.12) {
		fail(`site/src/app.css: dark surface ${surfKey}=${surfHex} is too bright`);
	}
	for (const [fgKey, minRatio] of requiredContrast) {
		const fgHex = siteTokens.get(fgKey);
		const ratio = contrastRatio(fgHex || '', surfHex);
		if (ratio < minRatio) {
			fail(`site/src/app.css: contrast(${fgKey}=${fgHex} on ${surfKey}=${surfHex}) = ${ratio.toFixed(2)}:1 < ${minRatio}:1`);
		}
	}
}

// 5. ArchitectureDiagram.svelte explicit dark surface fallbacks
const archPath = path.join(siteDir, 'src/lib/components/ArchitectureDiagram.svelte');
const archText = fs.readFileSync(archPath, 'utf8');
if (!/\.arch-node\s*\{[^}]*background(?:-color)?\s*:\s*var\(--surface,\s*#0[0-9a-f]{5}\)/i.test(archText)) {
	fail('ArchitectureDiagram.svelte: .arch-node must declare dark background with explicit dark hex fallback');
}
if (!/\.drand-strip\s*\{[^}]*background(?:-color)?\s*:\s*var\(--surface,\s*#0[0-9a-f]{5}\)/i.test(archText)) {
	fail('ArchitectureDiagram.svelte: .drand-strip must declare dark background with explicit dark hex fallback');
}

if (errors.length > 0) {
	console.error('Dark-mode verification FAILED:');
	for (const e of errors) console.error(`  - ${e}`);
	process.exit(1);
}

console.log(
	`Dark-mode verification passed: ${htmlShells.length} HTML shells locked, ${siteFiles.length} site files & worker UI audited, WCAG contrast verified.`
);
