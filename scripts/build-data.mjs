// Builds src/data/species.json from pvpoke's game master (MIT License, (c) 2019 pvpoke), with evolutions from PokeMiners' copy of the game's data.
// Usage: node scripts/build-data.mjs [--source=pvpoke|pokeminers] [--accept] [--out=path]
// Refuses to overwrite when the new data looks wrong, unless --accept is given.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { applyEvolutionDetails, applyEvolutions, applyOverrides, applySizes, gameEvolutionForms, gameEvolutions, gameGenderNeeds, gameSizes, genderNeedsProblems, fromPokeminersJson, fromPvpokeJson, sanityProblems, serialize } from './data-lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const OUT = args.out ? new URL(args.out, 'file://' + process.cwd() + '/') : new URL('../src/data/species.json', import.meta.url);
const OVERRIDES = new URL('../src/data/overrides.json', import.meta.url);
const SOURCES = {
  pvpoke: 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.min.json',
  pokeminers: 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json',
};

const source = args.source ?? 'pvpoke';
const gm = await (await fetch(SOURCES[source])).json();
const raw = source === 'pokeminers' ? fromPokeminersJson(gm) : fromPvpokeJson(gm);
// What evolves into what always comes from the game's own data.
const game = source === 'pokeminers' ? gm : await (await fetch(SOURCES.pokeminers)).json();
const evolved = applyEvolutions(applyOverrides(raw, existsSync(OVERRIDES) ? JSON.parse(readFileSync(OVERRIDES, 'utf8')) : []), gameEvolutions(game));
// So do the size classes of forms told apart by size (Pumpkaboo's pumpkin sizes).
const sized = applySizes(evolved.species, gameSizes(game));
const sizeProblems = sized.problems;
// And the gender an evolution needs (only female Snorunt become Froslass), and which form becomes which (Burmy's cloaks).
const species = applyEvolutionDetails(sized.species, gameGenderNeeds(game), gameEvolutionForms(game));
// A form missing size settings is judged with every size (safe); the refresh's sweep reports it for a look.
for (const p of sizeProblems) console.warn(p);
const before = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const problems = [...evolved.problems, ...sanityProblems(species, before), ...genderNeedsProblems(species, before)];
if (problems.length && !args.accept) {
  console.error('Data looks wrong, not writing:\n' + problems.join('\n'));
  process.exit(1);
}
writeFileSync(OUT, serialize(species));
console.log(`wrote ${species.length} species from ${source}${problems.length ? ' (accepted problems: ' + problems.length + ')' : ''}`);
