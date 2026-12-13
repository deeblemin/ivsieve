// Pure helpers for scripts/build-data.mjs, kept separate so they can be unit tested.

/** pvpoke game master -> species rows. Skips unreleased, mega, primal and shadow entries. */
export function fromPvpokeJson(gm) {
  return gm.pokemon
    .filter((p) => p.released !== false && p.baseStats && !p.speciesId.endsWith('_mega') && !/_mega_[xy]$/.test(p.speciesId) && !p.speciesId.endsWith('_primal'))
    .filter((p) => !p.speciesId.endsWith('_shadow'))
    .map((p) => ({
      id: p.speciesId, name: p.speciesName, dex: p.dex,
      base: { atk: p.baseStats.atk, def: p.baseStats.def, hp: p.baseStats.hp },
      family: p.family?.id ?? null,
    }));
}

/** PokeMiners game master -> species rows (fallback source). */
export function fromPokeminersJson(gm) {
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

export const serialize = (species) => JSON.stringify(species).replace(/\},\{/g, '},\n{') + '\n';
