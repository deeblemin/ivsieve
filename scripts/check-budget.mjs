// Fails when the built site grows past its size budget (gzip sizes, what phones actually download).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const gz = (p) => gzipSync(readFileSync(new URL(p, dist))).length;
const assets = readdirSync(new URL('assets/', dist));
const pick = (re) => assets.filter((f) => re.test(f)).map((f) => 'assets/' + f);
const KB = 1024;
const budgets = [
  ['index.html', ['index.html'], 8 * KB],
  // 64 KB since Dec 2026: the language check page (its own 4.5 KB script) was folded into the main page's word check,
  // then the device-wide language and its safety checks (link-fix confirmation, words marked as not working) were added.
  // 66 KB since 19 Dec 2026: setup names that follow the species, the name box under Options and its notes.
  // 67 KB since 21 Dec 2026: species names in the game language (shown and searched on every card).
  // 59 KB since 21 Dec 2026: the species table packed by column at build time (scripts/pack-species.mjs), and the
  // word check panel loaded only when opened. Lowered to keep that gain.
  // 61 KB since 21 Dec 2026: the note and confirmation for a species that can still evolve.
  // 62 KB since 22 Dec 2026: cards that close to a summary, and spreads' More options.
  // 64 KB since 22 Dec 2026, for the fixes from exploratory testing (stale copies, limits, links); to come back down once they land.
  ['main script', pick(/^index-.*\.js$/), 64 * KB],
  // The word check panel, loaded the first time it opens.
  ['word check', pick(/^wordPanel-.*\.js$/), 4 * KB],
  // The "Matching IVs" tables, loaded when that list is first opened.
  ['IV tables', pick(/^ivTables-.*\.js$/), 3 * KB],
  // Species names, loaded only for the game language chosen (each file on its own), and their search.
  ...pick(/^names-.*\.js$/).map((f) => [f.replace(/^assets\/names-(\w+)-.*$/, '$1 names'), [f], 12 * KB]),
  ['name search', pick(/^localNames-.*\.js$/), 2 * KB],
  ['word tables', pick(/^i18n-.*\.js$/), 8 * KB],
  // 40 KB since 21 Dec 2026, with the packed species table (was 50).
  ['worker script', pick(/^worker-.*\.js$/), 40 * KB],
  ['styles', pick(/\.css$/), 6 * KB],
];
let ok = true;
for (const [name, files, max] of budgets) {
  if (!files.length) { console.error(`missing ${name}`); ok = false; continue; }
  const size = files.reduce((n, f) => n + gz(f), 0);
  const line = `${name.padEnd(14)} ${(size / KB).toFixed(1).padStart(6)} KB gzip (budget ${max / KB} KB)`;
  if (size > max) { console.error('OVER  ' + line); ok = false; } else console.log('ok    ' + line);
}
const fonts = pick(/\.woff2$/).reduce((n, f) => n + statSync(new URL(f, dist)).size, 0);
console.log(`fonts          ${(fonts / KB).toFixed(1).padStart(6)} KB woff2 (budget 60 KB)`);
if (fonts > 60 * KB) ok = false;
process.exit(ok ? 0 : 1);
