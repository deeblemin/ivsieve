// Builds src/data/rankings.json, what "All species" goes by: pvpoke's rankings (MIT License, (c) 2019 pvpoke) and the best raid
// attackers, worked out from the game's own data.
// Usage: node scripts/build-rankings.mjs [--force] [--accept]
// Does nothing if this month's are here already (new ones are taken from the 10th on), unless --force is given. Refuses to overwrite when something looks wrong, unless --accept is.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GAME_MASTER, getJson } from './game-sources.mjs';
import { CUP_SPECIES, OPEN, cupsIn, dueForRefresh, mergeCups, raidAttackers, rankingProblems, rows, serializeRankings, specialIn, unrankedIn } from './rankings-lib.mjs';

const args = new Set(process.argv.slice(2));
const OUT = new URL('../src/data/rankings.json', import.meta.url);
const PVPOKE = 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/';
const ranking = (cup, cp) => getJson(`${PVPOKE}rankings/${cup}/overall/rankings-${cp}.json`);

const before = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const today = new Date().toISOString().slice(0, 10);
if (!args.has('--force') && !dueForRefresh(before, today)) {
  console.log(`rankings are from ${before.date}: nothing to do until the 10th of the next month`);
  process.exit(0);
}
const species = JSON.parse(readFileSync(new URL('../src/data/species.json', import.meta.url), 'utf8'));
const known = new Set(species.map((s) => s.id));
const [gm, game] = await Promise.all([getJson(`${PVPOKE}gamemaster.json`), getJson(GAME_MASTER)]);
const special = specialIn(gm.pokemon);
const open = {}, mega = {};
for (const [league, cup, cp] of OPEN) open[league] = rows(await ranking(cup, cp), known);
for (const [league, , cp] of OPEN.slice(0, 3)) mega[league] = rows(await ranking('mega', cp), known, true);
const cups = [];
for (const { file, ...cup } of cupsIn(gm.formats)) cups.push({ ...cup, date: today, species: rows(await ranking(...file), known).slice(0, CUP_SPECIES).map((r) => r[0]) });
const data = {
  date: today, open, mega, cups: mergeCups(cups, before?.cups), special, unranked: unrankedIn(species, { open, mega }),
  raid: raidAttackers(game, { released: new Set(species.map((s) => s.dex)), special: new Set(Object.values(special).flat()) }),
};
const problems = rankingProblems(data, before);
if (problems.length && !args.has('--accept')) {
  console.error('Rankings look wrong, not writing:\n' + problems.join('\n'));
  process.exit(1);
}
writeFileSync(OUT, serializeRankings(data));
console.log(`wrote rankings of ${today}: ${Object.entries(open).map(([l, r]) => `${l} ${r.length}`).join(', ')}; ${data.cups.length} cups${problems.length ? ` (accepted: ${problems.length})` : ''}`);
