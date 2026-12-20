// Pure helpers for scripts/build-data.mjs, kept separate so they can be unit tested.

const MEGA_ID = /_(mega|mega_x|mega_y|primal)$/;

/**
 * pvpoke game master -> species rows. Skips unreleased and shadow entries. Mega and Primal
 * forms are kept with `mega` set to the id of the form they evolve from: they are only ever
 * targets to rank against, since the game stores them as that form.
 */
export function fromPvpokeJson(gm) {
  // "Evolves from" comes from each species' list of evolutions: its "parent" field has errors (Carkol from Boltund, Manaphy from Phione).
  const parentOf = new Map(gm.pokemon.flatMap((p) => (p.family?.evolutions ?? []).map((c) => [c, p.speciesId])));
  return gm.pokemon
    .filter((p) => p.released !== false && p.baseStats && !p.speciesId.endsWith('_shadow'))
    .map((p) => ({
      id: p.speciesId, name: p.speciesName, dex: p.dex,
      base: { atk: p.baseStats.atk, def: p.baseStats.def, hp: p.baseStats.hp },
      family: p.family?.id ?? null,
      ...(parentOf.has(p.speciesId) ? { parent: parentOf.get(p.speciesId) } : {}),
      ...(MEGA_ID.test(p.speciesId) ? { mega: p.speciesId.replace(MEGA_ID, '') } : {}),
    }));
}

/** PokeMiners game master -> species rows (fallback source), with Mega and Primal forms from tempEvoOverrides. */
export function fromPokeminersJson(gm) {
  const out = [];
  const title = (id) => id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_(.+)$/.exec(t.templateId ?? '');
    if (!s || !m || !s.stats?.baseAttack || /_(NORMAL|MEGA|MEGA_X|MEGA_Y|PRIMAL)$/.test(m[2])) continue;
    const id = m[2].toLowerCase();
    const row = { id, name: title(id), dex: +m[1], base: { atk: s.stats.baseAttack, def: s.stats.baseDefense, hp: s.stats.baseStamina }, family: s.familyId ?? null,
      ...(s.parentPokemonId ? { parent: s.parentPokemonId.toLowerCase() } : {}) };
    out.push(row);
    for (const o of s.tempEvoOverrides ?? []) {
      const kind = /^TEMP_EVOLUTION_(MEGA|MEGA_X|MEGA_Y|PRIMAL)$/.exec(o.tempEvoId ?? '')?.[1];
      if (!kind || !o.stats?.baseAttack) continue;
      const suffix = kind.toLowerCase();
      const label = { mega: 'Mega', mega_x: 'Mega X', mega_y: 'Mega Y', primal: 'Primal' }[suffix];
      out.push({ id: `${id}_${suffix}`, name: `${row.name} (${label})`, dex: row.dex, base: { atk: o.stats.baseAttack, def: o.stats.baseDefense, hp: o.stats.baseStamina }, family: row.family, mega: id });
    }
  }
  return out;
}

/** Replace or add rows from the manual overrides list, then sort by dex and id. */
export function applyOverrides(species, overrides) {
  let out = species;
  for (const o of overrides) out = out.filter((s) => s.id !== o.id).concat([o]);
  return out.sort((a, b) => a.dex - b.dex || a.id.localeCompare(b.id));
}

/** Reasons to refuse new data: too few species, impossible stats, many removals, big stat jumps. */
export function sanityProblems(species, old) {
  const problems = [];
  if (species.length < 900) problems.push(`only ${species.length} species`);
  for (const s of species) {
    for (const k of ['atk', 'def', 'hp']) if (!(s.base[k] > 0 && s.base[k] < 600)) problems.push(`${s.id}: odd ${k} ${s.base[k]}`);
  }
  if (old) {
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
  return problems;
}

/** Gaps in the source data's evolutions (pvpoke lists none for Galarian Corsola). */
const PARENT_FIXES = { cursola: 'corsola_galarian' };

/**
 * Swap each row's parent id for the Pokedex number it evolves from ("from"), which is all the app
 * needs and much smaller. Parents missing from the list are dropped and returned, so the build can say so.
 */
export function resolveParents(species) {
  const byId = new Map(species.map((s) => [s.id, s]));
  const missing = [];
  const out = species.map(({ parent: p, ...s }) => {
    const parent = PARENT_FIXES[s.id] ?? p;
    if (!parent) return s;
    const from = byId.get(parent);
    // A parent outside the family is a data error: drop it, so the species only covers itself.
    if (!from || (from.family && s.family && from.family !== s.family)) { missing.push(`${s.id} <- ${parent}`); return s; }
    return from.dex === s.dex ? s : { ...s, from: from.dex };
  });
  return { species: out, missing };
}

export const serialize = (species) => JSON.stringify(species).replace(/\},\{/g, '},\n{') + '\n';
