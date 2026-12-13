// Builds src/data/species.json from pvpoke's game master (MIT License, (c) 2019 pvpoke).
// Usage: node scripts/build-data.mjs [--source=pvpoke|pokeminers] [--accept]
// Refuses to overwrite when the new data looks wrong, unless --accept is given.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const OUT = args.out ? new URL(args.out, 'file://' + process.cwd() + '/') : new URL('../src/data/species.json', import.meta.url);
const OVERRIDES = new URL('../src/data/overrides.json', import.meta.url);
const SOURCES = {
  pvpoke: 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.min.json',
  pokeminers: 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json',
};

async function fromPvpoke() {
  const gm = await (await fetch(SOURCES.pvpoke)).json();
  return gm.pokemon
    .filter((p) => p.released !== false && p.baseStats && !p.speciesId.endsWith('_mega') && !/_mega_[xy]$/.test(p.speciesId) && !p.speciesId.endsWith('_primal'))
    .filter((p) => !p.speciesId.endsWith('_shadow'))
    .map((p) => ({
      id: p.speciesId, name: p.speciesName, dex: p.dex,
      base: { atk: p.baseStats.atk, def: p.baseStats.def, hp: p.baseStats.hp },
      family: p.family?.id ?? null,
    }));
}

async function fromPokeminers() {
  const gm = await (await fetch(SOURCES.pokeminers)).json();
  const out = [];
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_(.+)$/.exec(t.templateId ?? '');
    if (!s || !m || !s.stats?.baseAttack || /_(NORMAL|MEGA|MEGA_X|MEGA_Y|PRIMAL)$/.test(m[2])) continue;
    const id = m[2].toLowerCase();
    out.push({
      id, name: id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), dex: +m[1],
      base: { atk: s.stats.baseAttack, def: s.stats.baseDefense, hp: s.stats.baseStamina },
      family: s.familyId ?? null,
    });
  }
  return out;
}

const source = args.source ?? 'pvpoke';
let species = source === 'pokeminers' ? await fromPokeminers() : await fromPvpoke();

// manual overrides: [{ id, name, dex, base: {atk,def,hp}, family }]
if (existsSync(OVERRIDES)) {
  for (const o of JSON.parse(readFileSync(OVERRIDES, 'utf8'))) {
    species = species.filter((s) => s.id !== o.id).concat([o]);
  }
}
species.sort((a, b) => a.dex - b.dex || a.id.localeCompare(b.id));

// sanity checks against the current file
const problems = [];
if (species.length < 900) problems.push(`only ${species.length} species`);
for (const s of species) {
  for (const k of ['atk', 'def', 'hp']) if (!(s.base[k] > 0 && s.base[k] < 600)) problems.push(`${s.id}: odd ${k} ${s.base[k]}`);
}
if (existsSync(OUT)) {
  const old = JSON.parse(readFileSync(OUT, 'utf8'));
  const byId = new Map(species.map((s) => [s.id, s]));
  const removed = old.filter((s) => !byId.has(s.id));
  if (removed.length > old.length * 0.02) problems.push(`${removed.length} species disappeared, e.g. ${removed.slice(0, 5).map((s) => s.id).join(', ')}`);
  for (const o of old) {
    const n = byId.get(o.id);
    if (!n) continue;
    for (const k of ['atk', 'def', 'hp']) {
      if (Math.abs(n.base[k] - o.base[k]) / o.base[k] > 0.2) problems.push(`${o.id}: ${k} ${o.base[k]} -> ${n.base[k]}`);
    }
  }
}
if (problems.length && !args.accept) {
  console.error('Data looks wrong, not writing:\n' + problems.join('\n'));
  process.exit(1);
}
writeFileSync(OUT, JSON.stringify(species).replace(/\},\{/g, '},\n{') + '\n');
console.log(`wrote ${species.length} species from ${source}${problems.length ? ' (accepted problems: ' + problems.length + ')' : ''}`);
