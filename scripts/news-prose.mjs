#!/usr/bin/env node
// Keeps score comparisons inside Arabic sentences readable right-to-left.
// A "3 - 1" run is laid out left-to-right by the browser, so an Arabic reader
// hits the second number first. Inside running text the two numbers are
// separated by the word مقابل. The dash survives only in a standalone
// scoreline, where each number sits beside its own team.
//
// Usage: node scripts/news-prose.mjs [--check]
//   (no flag)  rewrite news/index.html and data/news.json in place
//   --check    report only, exit 1 when a prose score still uses a dash

import { readFileSync, writeFileSync } from 'node:fs';

const PROSE = /(أعلى نتيجة في الجولة \()(\d+)-(\d+)(\))/g;
const toProse = (s) => s.replace(PROSE, (_m, a, x, y, b) => `${a}${x} مقابل ${y}${b}`);

const files = ['news/index.html', 'data/news.json'];
const check = process.argv.includes('--check');
let bad = 0;

for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const hits = src.match(PROSE) || [];
  const out = toProse(src);
  if (hits.length) {
    bad += hits.length;
    console.log(`${f}: ${hits.length} prose score(s) rewritten`);
    if (!check) writeFileSync(f, out);
  } else {
    console.log(`${f}: clean`);
  }
}

// Scan the rendered page for any digit-dash-digit that is still sitting in text.
const page = readFileSync('news/index.html', 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ');
const plain = page.replace(/<[^>]+>/g, ' ');
const runs = [...plain.matchAll(/\d+\s*-\s*\d+/g)].map((m) => m[0].trim());
const prose = runs.filter((r) => !/^\d+\s+-\s+\d+$/.test(r));
console.log(`scan: ${runs.length} numeric runs, ${runs.length - prose.length} standalone scorelines, ${prose.length} prose dash(es)`);
if (prose.length) { bad += prose.length; console.log('prose still using a dash:', prose.join(' | ')); }

if (check && bad) process.exit(1);
