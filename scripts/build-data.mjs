// Builds src/data/species.json from pvpoke's game master (MIT License, (c) 2019 pvpoke), with evolutions from PokeMiners' copy of the game's data.
// Usage: node scripts/build-data.mjs [--source=pvpoke|pokeminers] [--accept] [--out=path]
// Refuses to overwrite when the new data looks wrong, unless --accept is given.
import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { applyCostumes, applyStays, applyTypes, gameStays, applyEvolutionDetails, applyEvolutions, applyFamilies, applyOverrides, gameFamilies, selectSpecies, applySizes, costumeProblems, gameCostumes, gameEvolutionForms, gameEvolutions, gameGenderNeeds, gameSizes, genderNeedsProblems, fromPokeminersJson, fromPvpokeJson, sanityProblems, serialize, staleGameData } from './data-lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const OUT = args.out ? new URL(args.out, 'file://' + process.cwd() + '/') : new URL('../src/data/species.json', import.meta.url);
const OVERRIDES = new URL('../src/data/overrides.json', import.meta.url);
const SOURCES = {
  pvpoke: 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.min.json',
  pokeminers: 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json',
};

/** In the game, though pvpoke leaves them out of its PvP rankings (it marks them "released: false"). */
const INCLUDE = {
  ditto: 'in the game since 2016; it only transforms, so PvP rankings leave it out',
  shedinja: 'in the game since 2020 (from evolving Nincada); its 1 HP keeps it out of PvP rankings',
};

const source = args.source ?? 'pvpoke';
const gm = await (await fetch(SOURCES[source])).json();
// What evolves into what, and families, always come from the game's own data.
const game = source === 'pokeminers' ? gm : await (await fetch(SOURCES.pokeminers)).json();
// It is often behind the game: the refresh opens an issue when it is far behind.
const stale = staleGameData(await fetch('https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/timestamp.txt').then((r) => r.text(), () => ''));
if (stale) console.warn(stale);
if (stale && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `stale=${stale}\n`);
const edges = gameEvolutions(game);
const raw = applyFamilies(source === 'pokeminers' ? fromPokeminersJson(gm) : selectSpecies(fromPvpokeJson(gm), edges, INCLUDE), gameFamilies(game));
const evolved = applyEvolutions(applyOverrides(raw, existsSync(OVERRIDES) ? JSON.parse(readFileSync(OVERRIDES, 'utf8')) : []), edges);
// So do the size classes of forms told apart by size (Pumpkaboo's pumpkin sizes).
const sized = applySizes(evolved.species, gameSizes(game));
const sizeProblems = sized.problems;
// And the gender an evolution needs (only female Snorunt become Froslass), and which form becomes which (Burmy's cloaks).
const detailed = applyEvolutionDetails(sized.species, gameGenderNeeds(game), gameEvolutionForms(game));
// And the forms the search counts as costumes that have their own stats (Armored Mewtwo).
const costumed = applyCostumes(detailed, gameCostumes(game));
// And the types that tell forms with different stats apart (Rotom's).
const typed = applyTypes(costumed);
// And those the game never lets go (Mew).
const kept = applyStays(typed.species, gameStays(game));
const species = kept.species;
// A form missing size settings is judged with every size (safe); the refresh's sweep reports it for a look.
for (const p of [...sizeProblems, ...typed.problems, ...kept.problems]) console.warn(p);
const before = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const problems = [...evolved.problems, ...sanityProblems(species, before), ...genderNeedsProblems(species, before), ...costumeProblems(species, before)];
if (problems.length && !args.accept) {
  console.error('Data looks wrong, not writing:\n' + problems.join('\n'));
  process.exit(1);
}
writeFileSync(OUT, serialize(species));
console.log(`wrote ${species.length} species from ${source}${problems.length ? ' (accepted problems: ' + problems.length + ')' : ''}`);
