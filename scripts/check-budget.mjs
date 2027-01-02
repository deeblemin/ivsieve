// Fails when the built site grows past its size budget (gzip sizes, what phones actually download).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const gz = (p) => gzipSync(readFileSync(new URL(p, dist))).length;
const assets = readdirSync(new URL('assets/', dist));
const pick = (re) => assets.filter((f) => re.test(f)).map((f) => 'assets/' + f);
const KB = 1024;
/** Every script the page asks for right away: the bundler may move parts of the main one into files of their own, which the page then lists too. */
const first = [...new Set([...readFileSync(new URL('index.html', dist), 'utf8').matchAll(/(?:src|href)="\.\/(assets\/[\w-]+\.js)"/g)].map((m) => m[1]))].filter((f) => !/\/(species|i18n)-/.test(f));
const budgets = [
  // 9 KB since 30 Dec 2026: the questions about “All species” (0.9 KB), and its switch.
  ['index.html', ['index.html'], 9 * KB],
  // 64 KB since Dec 2026: the language check page (its own 4.5 KB script) was folded into the main page's word check,
  // then the device-wide language and its safety checks (link-fix confirmation, words marked as not working) were added.
  // 66 KB since 19 Dec 2026: setup names that follow the species, the name box under Options and its notes.
  // 67 KB since 21 Dec 2026: species names in the game language (shown and searched on every card).
  // 59 KB since 21 Dec 2026: the species table packed by column at build time (scripts/pack-species.mjs), and the
  // word check panel loaded only when opened. Lowered to keep that gain.
  // 61 KB since 21 Dec 2026: the note and confirmation for a species that can still evolve.
  // 62 KB since 22 Dec 2026: cards that close to a summary, and spreads' More options.
  // 64 KB since 22 Dec 2026, for the fixes from exploratory testing (stale copies, limits, links); to come back down once they land.
  // 50 KB since 22 Dec 2026: the species table moved to its own file (below).
  // 51 KB since 22 Dec 2026: the Above level 40 protection, and costume forms told apart (Armored Mewtwo).
  // 58 KB since 23 Dec 2026: the third round's fixes (per-form verdicts, notes on what strings take, changed copies).
  // Looked at the same day: nearly all of it is the page itself, in use from the first draw, and the 6 KB cost about 40 ms on slow 4G.
  // 59 KB since 23 Dec 2026: stat limits that stay with the species they were set for (0.1 KB over after the UX review's changes).
  // 60 KB since 24 Dec 2026: the seventh round's fixes (messages and links shown when they can't be copied or acted on).
  // 60.5 KB since 24 Dec 2026: the tenth round's fixes (terms where the game ignores "!", numbers too long to save).
  // 62 KB since 24 Dec 2026: adding several setups from one link, with Undo. What it shows is in its own file (below).
  // 63.5 KB since 24 Dec 2026: short links to one setup, with what reads them (src/app/inflate.ts) before the page starts.
  // 64.5 KB since 24 Dec 2026: the player's own choices for what new setups keep (0.9 KB, in use from the first draw).
  // 65 KB since 24 Dec 2026: a warning about search terms typed without "&", or with a stray comma or "!" (0.3 KB).
  // 66 KB since 25 Dec 2026: the page's code split into files, which reach each other's values through small functions (0.4 KB).
  // 66.5 KB since 25 Dec 2026: What to keep in groups before the strings, and what the strings select named in full (0.3 KB).
  // 67 KB since 25 Dec 2026: the Adventure Effect protection (under 0.1 KB), when 43 bytes were left.
  // 67.5 KB since 25 Dec 2026: the tag question covers "@" terms, types and numbers, with a search for them (0.3 KB).
  // 68 KB since 25 Dec 2026: what a risky tag can cost said in full, and its search kept under the strings (0.2 KB).
  // 68.5 KB since 26 Dec 2026: the full list of tag names to avoid, the same for all settings (0.2 KB).
  // 69.5 KB since 26 Dec 2026: evolutions whose best IVs are kept already told apart, and what to add for another setup's keepers (0.9 KB).
  // 70 KB since 26 Dec 2026: top lists remembered, and names prepared only when searched (0.1 KB, for a third less start-up work on a slow phone).
  // 71.5 KB since 27 Dec 2026: “Protect them here too”, which adds what another setup keeps to this one (1 KB).
  // 72 KB since 27 Dec 2026: the strings and “Copied ✓” on the screen after a tap whose button goes away (0.2 KB), when 59 bytes were left.
  // 77 KB since 30 Dec 2026: two kinds of setup, their settings, and the switch between them (5 KB, about 30 ms on slow 4G). What only
  // “All species” needs is in files of its own (below).
  // 77.5 KB since 2 Jan 2027: “Clear”, and the strings' column ending above the bar (0.4 KB).
  ['main script', first, 77.5 * KB],
  // “All species”: its cards and strings, the rankings, and the worker's part (once for the workers, once as the page's fallback). Loaded
  // the first time such a setup opens. The rankings grow a little with every limited cup, as one that has ended is kept.
  // 16 KB since 2 Jan 2027: what is kept for a species, beside the exceptions (0.9 KB).
  ['all species', pick(/^(view|text)-.*\.js$/), 16 * KB],
  ['rankings', pick(/^rankings-.*\.js$/), 10 * KB],
  ['all, in workers', pick(/^job-.*\.js$/), 8 * KB],
  // The packed species table, in its own file since 22 Dec 2026: it changes only with the data, so it stays cached
  // across code-only releases. The page hands it to the workers, so it is downloaded once.
  ['species table', pick(/^species-.*\.js$/), 21 * KB],
  // The word check panel, loaded the first time it opens.
  // 5 KB since 23 Dec 2026: the attack types, checked with one search.
  ['word check', pick(/^wordPanel-.*\.js$/), 5 * KB],
  // Copying and adding several setups, loaded the first time it is needed.
  // 6.5 KB since 27 Dec 2026: naming each before it is added, and its settings to look at first.
  // 8 KB since 30 Dec 2026: what a setup for all species asks for (0.2 KB).
  // 7 KB since 27 Dec 2026: whose keepers here each setup in a link would take.
  ['several setups', pick(/^bulkPanel-.*\.js$/), 8 * KB],
  // The "Matching IVs" tables, loaded when that list is first opened.
  ['IV tables', pick(/^ivTables-.*\.js$/), 4 * KB],
  // Species names, loaded only for the game language chosen (each file on its own), and their search.
  ...pick(/^names-.*\.js$/).map((f) => [f.replace(/^assets\/names-(\w+)-.*$/, '$1 names'), [f], 12 * KB]),
  ['name search', pick(/^localNames-.*\.js$/), 2 * KB],
  // 11 KB since 23 Dec 2026: all 18 types in every language, to leave out second charged attacks, and 1.4 KB of shared code
  // about forms that the bundler moved here from the main script.
  ['word tables', pick(/^i18n-.*\.js$/), 11 * KB],
  // 40 KB since 21 Dec 2026, with the packed species table (was 50). 17 KB since 22 Dec 2026: the workers get the table
  // from the page. Counts the worker's engine, its first file, and the page's own copy of the engine (its fallback).
  // 18 KB since 23 Dec 2026: each Pokémon judged by its own keepers, and forms told apart by type.
  // 18.5 KB since 2 Jan 2027: it was a few bytes under, so that new names for the page's other files, which it lists, went over.
  ['worker script', pick(/^worker(Entry)?-.*\.js$/), 18.5 * KB],
  // 7 KB since 2 Jan 2027: what is kept for a species, beside the exceptions.
  ['styles', pick(/\.css$/), 7 * KB],
];
let ok = true;
// The species table ships once, in its own file: a second copy in the main script or a worker would double what a visit
// downloads without any budget line noticing. Its first row's name is the marker.
const SPECIES_MARK = JSON.parse(readFileSync(new URL('../src/data/species.json', import.meta.url), 'utf8'))[0].name;
for (const f of pick(/^(index|worker|workerEntry)-.*\.js$/)) {
  if (readFileSync(new URL(f, dist), 'utf8').includes(SPECIES_MARK)) { console.error(`DUPLICATE  ${f} has its own copy of the species table`); ok = false; }
}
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
