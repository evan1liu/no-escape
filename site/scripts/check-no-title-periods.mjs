#!/usr/bin/env node
/**
 * Automated regression guard preventing trailing periods on big display titles,
 * hero headlines, section/slide headings (h1/h2), and the canonical No Escape motto.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(__dirname, '..');
const repoDir = path.resolve(siteDir, '..');

const CANONICAL_MOTTO = 'Spend more time on the valuable things in life';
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

function stripTagsAndExpressions(html) {
	return html
		.replace(/\{' '\}/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function checkHeadingBlock(rel, content, tagRegex) {
	let m;
	while ((m = tagRegex.exec(content)) !== null) {
		const inner = m[2];
		const text = stripTagsAndExpressions(inner);
		const line = content.slice(0, m.index).split('\n').length;
		if (!text || text.includes('{')) continue;

		// Trailing period on full heading / title
		if (text.endsWith('.')) {
			fail(`${rel}:${line}: <${m[1]}> must not end with a period: "${text}"`);
		}

		// Trailing period on any inner span segment of a big display heading (e.g. "Self-hosted.")
		const spanRe = /<span[^>]*>([^<]+)<\/span>/gi;
		let sm;
		while ((sm = spanRe.exec(inner)) !== null) {
			const spanText = sm[1].trim();
			if (spanText.endsWith('.')) {
				fail(`${rel}:${line}: <${m[1]}> segment must not end with a period: "${spanText}"`);
			}
		}

		// Sentence break period inside h1/h2 display headline (e.g. "Self-hosted. $0/mo")
		if (/^h[12]$/i.test(m[1]) && /\.\s+[A-Z0-9$]/.test(text)) {
			fail(`${rel}:${line}: <${m[1]}> must not contain sentence periods: "${text}"`);
		}

		// No middle dots in headings
		if (/^h[12]$/i.test(m[1]) && text.includes('·')) {
			fail(`${rel}:${line}: <${m[1]}> must not contain middle dots: "${text}"`);
		}
	}
}

function checkMottoOccurrences(rel, content) {
	const lines = content.split('\n');
	lines.forEach((line, idx) => {
		if (line.includes(`${CANONICAL_MOTTO}.`)) {
			fail(`${rel}:${idx + 1}: motto must not end with a period: "${line.trim()}"`);
		}
	});
}

// 1. Scan site/src/
for (const file of walk(path.join(siteDir, 'src'), ['.svelte', '.html'])) {
	const rel = path.relative(repoDir, file);
	const content = fs.readFileSync(file, 'utf8');
	checkHeadingBlock(rel, content, /<(h1|h2|title)\b[^>]*>([\s\S]*?)<\/\1>/gi);
	checkMottoOccurrences(rel, content);
}

// 2. Scan worker/src/ui/
for (const file of walk(path.join(repoDir, 'worker/src/ui'), ['.ts'])) {
	const rel = path.relative(repoDir, file);
	const content = fs.readFileSync(file, 'utf8');
	checkHeadingBlock(rel, content, /<(h1|h2|title)\b[^>]*>([\s\S]*?)<\/\1>/gi);
	checkMottoOccurrences(rel, content);
}

// 3. Scan README.md and worker/README.md
for (const rel of ['README.md', 'worker/README.md']) {
	const full = path.join(repoDir, rel);
	if (!fs.existsSync(full)) continue;
	const content = fs.readFileSync(full, 'utf8');
	checkMottoOccurrences(rel, content);
	content.split('\n').forEach((line, idx) => {
		if (/^#{1,2}\s+/.test(line) && line.trim().endsWith('.')) {
			fail(`${rel}:${idx + 1}: markdown heading must not end with a period: "${line.trim()}"`);
		}
	});
}

// 4. Verify canonical motto is present (without period) on key surfaces
const requiredMottoFiles = [
	'README.md',
	'site/src/app.html',
	'site/src/routes/+page.svelte',
	'worker/src/ui/index.ts',
	'worker/src/ui/views.ts'
];
for (const rel of requiredMottoFiles) {
	const full = path.join(repoDir, rel);
	const content = fs.readFileSync(full, 'utf8');
	if (!content.includes(CANONICAL_MOTTO)) {
		fail(`${rel}: missing canonical motto "${CANONICAL_MOTTO}"`);
	}
}

if (errors.length > 0) {
	console.error('Title/motto period check failed:');
	for (const err of errors) {
		console.error(`  - ${err}`);
	}
	process.exit(1);
}

console.log('Title/motto period checks passed.');
