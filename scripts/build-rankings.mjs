// Builds src/data/rankings.json, what "All species" goes by: pvpoke's rankings (MIT License, (c) 2019 pvpoke) and the best raid
// attackers, worked out from the game's own data.
// Usage: node scripts/build-rankings.mjs [--accept]
// Writes only if something changed. Refuses to overwrite when something looks wrong, unless --accept is given.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GAME_MASTER, getJson } from './game-sources.mjs';
import { CUP_SPECIES, OPEN, cupsIn, mergeCups, raidAttackers, rankingProblems, rows, sameRankings, serializeRankings, specialIn, unrankedIn, waitingIn } from './rankings-lib.mjs';

const args = new Set(process.argv.slice(2));
const OUT = new URL('../src/data/rankings.json', import.meta.url);
// Only ever pvpoke's master branch. Its preview of the next season rests on guesses about moves: it is made on a branch of its own, shown at an
// address of its own, and merged on the day the season starts.
const PVPOKE = 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/';
const ranking = (cup, cp) => getJson(`${PVPOKE}rankings/${cup}/overall/rankings-${cp}.json`);

const before = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const today = new Date().toISOString().slice(0, 10);
const species = JSON.parse(readFileSync(new URL('../src/data/species.json', import.meta.url), 'utf8'));
const known = new Set(species.map((s) => s.id));
const gm = await getJson(`${PVPOKE}gamemaster.json`), offered = cupsIn(gm.formats);
/** These cups with their rankings. One that has none yet is left for another day. */
async function cupRankings(list) {
  const out = [];
  for (const { file, ...cup } of list) {
    const best = await ranking(...file).then((r) => rows(r, known).slice(0, CUP_SPECIES).map((x) => x[0]), (e) => { console.log(`${cup.id}: ${e.message}`); return []; });
    if (best.length) out.push({ ...cup, date: today, species: best }); else console.log(`${cup.id}: no ranking yet`);
  }
  return out;
}
const game = await getJson(GAME_MASTER);
const special = specialIn(gm.pokemon);
const open = {}, mega = {};
for (const [league, cup, cp] of OPEN) open[league] = rows(await ranking(cup, cp), known);
for (const [league, , cp] of OPEN.slice(0, 3)) mega[league] = rows(await ranking('mega', cp), known, true);
const cups = await cupRankings(offered);
const data = {
  date: today, open, mega, cups: mergeCups(cups, before?.cups, offered.map((c) => c.id)), special, ...waitingIn(unrankedIn(species, { open, mega }), before, today),
  raid: raidAttackers(game, { released: new Set(species.map((s) => s.dex)), special: new Set(Object.values(special).flat()) }),
};
if (sameRankings(data, before)) {
  console.log(`nothing changed since ${before.date}`);
  process.exit(0);
}
const problems = rankingProblems(data, before);
if (problems.length && !args.has('--accept')) {
  console.error('Rankings look wrong, not writing:\n' + problems.join('\n'));
  process.exit(1);
}
writeFileSync(OUT, serializeRankings(data));
console.log(`wrote rankings of ${today}: ${Object.entries(open).map(([l, r]) => `${l} ${r.length}`).join(', ')}; ${data.cups.length} cups${problems.length ? ` (accepted: ${problems.length})` : ''}`);
