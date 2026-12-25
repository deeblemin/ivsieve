// Pure helpers for scripts/build-data.mjs, kept separate so they can be unit tested.

const MEGA_ID = /_(mega|mega_x|mega_y|primal)$/;

/**
 * pvpoke game master -> species rows. Skips shadow entries. Mega and Primal forms are kept with `mega` set to
 * the id of the form they evolve from: they are only ever targets to rank against, since the game stores them as
 * that form. pvpoke's "released: false" means "not in its PvP rankings", not "not in the game" (Ditto, Spewpa):
 * those rows are marked `unranked`, and selectSpecies decides which to keep.
 */
export function fromPvpokeJson(gm) {
  return gm.pokemon
    .filter((p) => p.baseStats && !p.speciesId.endsWith('_shadow'))
    .map((p) => ({
      id: p.speciesId, name: p.speciesName, dex: p.dex,
      base: { atk: p.baseStats.atk, def: p.baseStats.def, hp: p.baseStats.hp },
      family: p.family?.id ?? null,
      types: (p.types ?? []).filter((t) => t !== 'none'),
      ...(MEGA_ID.test(p.speciesId) ? { mega: p.speciesId.replace(MEGA_ID, '') } : {}),
      ...(p.released === false ? { unranked: true } : {}),
    }));
}

/**
 * Which rows to keep: every ranked one; every earlier evolution of a kept species (a species must be listed to be
 * covered as an earlier stage: Spewpa for Vivillon); and the unranked ones named in `include`, each with a reason.
 */
export function selectSpecies(rows, edges, include = {}) {
  const keep = new Set(rows.filter((r) => !r.unranked || r.id in include).map((r) => r.dex));
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of edges) if (keep.has(to) && !keep.has(from) && rows.some((r) => r.dex === from)) { keep.add(from); grew = true; }
  }
  const ancestors = new Set([...keep].filter((d) => !rows.some((r) => r.dex === d && (!r.unranked || r.id in include))));
  return rows
    .filter((r) => !r.unranked || r.id in include || (ancestors.has(r.dex) && !r.mega))
    .map(({ unranked: _u, ...r }) => r);
}

/** The family of each Pokedex number, from the game's own data (pvpoke leaves it out for some: Gastrodon, Corsola, Megas). */
export function gameFamilies(gm) {
  const out = new Map();
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_/.exec(t.templateId ?? '');
    if (s?.familyId && m && !out.has(+m[1])) out.set(+m[1], s.familyId);
  }
  return out;
}
/** Gives every row its number's family from the game's data, where the game has one. */
export const applyFamilies = (species, families) => species.map((s) => ({ ...s, family: families.get(s.dex) ?? s.family }));

/**
 * The game's name for a form as the id used here, which is pvpoke's. The site reads a form's region and gender from its id
 * (src/data/index.ts): under the game's own "meowth_alola", Alolan Meowth would pass for the original.
 */
const siteId = (id, dex) => id.replace(/_alola$/, '_alolan').replace(/^tauros_paldea_/, 'tauros_').replace(/_paldea$/, '_paldean')
  .replace(/^mewtwo_a$/, 'mewtwo_armored').replace(/^nidoran$/, dex === 29 ? 'nidoran_female' : 'nidoran_male');

/** The game's own data ("game master") -> species rows (fallback source), with Mega and Primal forms from tempEvoOverrides. */
export function fromGameJson(gm) {
  const out = [];
  const title = (id) => id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_(.+)$/.exec(t.templateId ?? '');
    if (!s || !m || !s.stats?.baseAttack || /_(NORMAL|MEGA|MEGA_X|MEGA_Y|PRIMAL)$/.test(m[2])) continue;
    const id = siteId(m[2].toLowerCase(), +m[1]);
    const row = { id, name: title(id), dex: +m[1], base: { atk: s.stats.baseAttack, def: s.stats.baseDefense, hp: s.stats.baseStamina }, family: s.familyId ?? null, types: [s.type, s.type2].filter(Boolean).map((t) => t.replace('POKEMON_TYPE_', '').toLowerCase()) };
    out.push(row);
    for (const o of s.tempEvoOverrides ?? []) {
      const kind = /^TEMP_EVOLUTION_(MEGA|MEGA_X|MEGA_Y|PRIMAL)$/.exec(o.tempEvoId ?? '')?.[1];
      if (!kind || !o.stats?.baseAttack) continue;
      const suffix = kind.toLowerCase();
      const label = { mega: 'Mega', mega_x: 'Mega X', mega_y: 'Mega Y', primal: 'Primal' }[suffix];
      out.push({ id: `${id}_${suffix}`, name: `${row.name} (${label})`, dex: row.dex, base: { atk: o.stats.baseAttack, def: o.stats.baseDefense, hp: o.stats.baseStamina }, family: row.family, types: row.types, mega: id });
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

/**
 * What can evolve into what, as [from, to] Pokedex numbers, from the game's own data (its "game master"):
 * each species' evolution branches are what the game's Evolve button offers. pvpoke's family data had errors
 * (Poltchageist "from" Sinistcha, Carkol from Boltund) and lists evolutions the game doesn't allow (Scyther to Kleavor).
 */
export function gameEvolutions(gm) {
  const dexOf = new Map();
  const settings = [];
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_/.exec(t.templateId ?? '');
    if (s?.pokemonId && m) { dexOf.set(s.pokemonId, +m[1]); settings.push(s); }
  }
  const edges = new Map();
  for (const s of settings) {
    for (const b of s.evolutionBranch ?? []) {
      const from = dexOf.get(s.pokemonId), to = dexOf.get(b.evolution);
      if (from && to && from !== to) edges.set(`${from}>${to}`, [from, to]);
    }
  }
  return [...edges.values()].sort((x, y) => x[1] - y[1] || x[0] - y[0]);
}

/**
 * Give each row the Pokedex number it evolves from ("from"), when that species is in the list too.
 * A species that seems to evolve from two is left without one (it then only covers itself) and reported.
 */
export function applyEvolutions(species, edges) {
  const dexes = new Set(species.map((s) => s.dex));
  const problems = [];
  const fromOf = new Map();
  for (const [from, to] of edges) if (dexes.has(from)) fromOf.set(to, [...(fromOf.get(to) ?? []), from]);
  for (const [to, froms] of fromOf) if (froms.length > 1) problems.push(`#${to} evolves from several: ${froms.join(', ')}`);
  // A gap in a chain: the species would cover none of its earlier stages, without a word. Refuse it instead.
  for (const [from, to] of edges) if (dexes.has(to) && !dexes.has(from)) problems.push(`#${to} evolves from #${from}, which isn't listed`);
  const out = species.map(({ from: _old, ...s }) => {
    const froms = fromOf.get(s.dex);
    return froms?.length === 1 ? { ...s, from: froms[0] } : s;
  });
  return { species: out, problems };
}

/**
 * The gender an evolution needs, by the Pokedex number it evolves into, where every way into that number needs the
 * same one (Snorunt to Froslass: female; Kirlia to Gallade: male). Evolutions that split by gender into their own
 * forms (Espurr to Meowstic) need both, so they aren't listed: those forms are told apart by their own entries.
 */
export function gameGenderNeeds(gm) {
  const dexOf = new Map(), settings = [];
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const m = /^V(\d{4})_POKEMON_/.exec(t.templateId ?? '');
    if (s?.pokemonId && m) { dexOf.set(s.pokemonId, +m[1]); settings.push(s); }
  }
  const into = new Map();
  for (const s of settings) {
    for (const b of s.evolutionBranch ?? []) {
      const to = dexOf.get(b.evolution);
      if (to && to !== dexOf.get(s.pokemonId)) into.set(to, [...(into.get(to) ?? []), b.genderRequirement ?? 'ANY']);
    }
  }
  const out = new Map();
  for (const [to, gs] of into) if (gs.every((g) => g === gs[0]) && (gs[0] === 'MALE' || gs[0] === 'FEMALE')) out.set(to, gs[0].toLowerCase());
  return out;
}

/**
 * The forms each form evolves from, by id, where the game says which and that's only some of the forms of the number it
 * evolves from: a Plant Cloak Burmy becomes a Plant Cloak Wormadam. Shown only (the cloaks can't be told apart in a search).
 */
export function gameEvolutionForms(gm) {
  const out = new Map();
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    if (!s?.form) continue;
    for (const b of s.evolutionBranch ?? []) {
      if (!b.form) continue;
      const to = b.form.toLowerCase(), from = s.form.toLowerCase();
      out.set(to, [...new Set([...(out.get(to) ?? []), from])]);
    }
  }
  return out;
}

/** Writes the gender an evolution needs ("needs") and the forms it evolves from ("fromForms", see above) on the rows. */
export function applyEvolutionDetails(species, needs, forms) {
  const ids = new Set(species.map((s) => s.id));
  return species.map(({ needs: _n, fromForms: _f, ...s }) => {
    const out = { ...s };
    if (!s.mega && needs.has(s.dex)) out.needs = needs.get(s.dex);
    const from = (forms.get(s.id) ?? []).filter((id) => ids.has(id));
    const siblings = species.filter((x) => x.dex === s.from && !x.mega);
    if (!s.mega && s.from && from.length && from.every((id) => siblings.some((x) => x.id === id)) && from.length < siblings.length) out.fromForms = from.sort();
    return out;
  });
}

/** A change in which evolutions need a gender: worth a look before it reaches the strings. */
export function genderNeedsProblems(species, old) {
  if (!old?.some((s) => s.needs)) return [];
  const key = (rows) => rows.filter((s) => s.needs).map((s) => `${s.id}:${s.needs}`).sort().join(', ');
  return key(species) === key(old) ? [] : [`evolutions needing a gender changed: was ${key(old)}; now ${key(species)}`];
}

/**
 * The size classes each form can come in, from the game's size settings, for forms that have them (only
 * Pumpkaboo and Gourgeist today, whose pumpkin sizes each fill one band of heights). Keyed by the form's
 * id as written here ("pumpkaboo_large"). Heights below xsLowerBound are XXS, below mLowerBound XS, up to
 * mUpperBound unlabelled ("m"), up to xlUpperBound XL, and above that XXL; a band of zero width can't happen.
 */
export function gameSizes(gm) {
  const out = new Map();
  for (const t of gm) {
    const s = t.data?.pokemonSettings;
    const z = s?.sizeSettings;
    const m = /^V\d{4}_POKEMON_(.+)$/.exec(t.templateId ?? '');
    if (!z || !m || !s.form) continue;
    const lo = z.xxsLowerBound, hi = z.xxlUpperBound;
    const bands = [['xxs', lo, z.xsLowerBound], ['xs', z.xsLowerBound, z.mLowerBound], ['m', z.mLowerBound, z.mUpperBound], ['xl', z.mUpperBound, z.xlUpperBound], ['xxl', z.xlUpperBound, hi]];
    const sizes = bands.filter(([c, a, b]) => b > a || (c === 'm' && b >= a && a > lo && b < hi)).map(([c]) => c);
    if (sizes.length) out.set(m[1].toLowerCase(), sizes);
  }
  return out;
}

/**
 * Give "sizes" to the forms of a Pokedex number whose size classes don't all match (so the search can tell them
 * apart by size). A form the game's data doesn't name is reported and left without, so it is judged with all of them.
 */
export function applySizes(species, sizes) {
  const problems = [];
  const sized = new Set(species.filter((s) => sizes.has(s.id)).map((s) => s.dex));
  const out = species.map(({ sizes: _old, ...s }) => {
    if (!sized.has(s.dex) || s.mega) return s;
    const z = sizes.get(s.id);
    if (!z) { problems.push(`${s.id}: no size settings, though other forms of #${s.dex} have them`); return s; }
    return { ...s, sizes: z };
  });
  // only worth keeping where the classes differ between forms of one number
  const keep = new Set([...sized].filter((d) => new Set(out.filter((s) => s.dex === d && s.sizes).map((s) => s.sizes.join())).size > 1));
  return { species: out.map((s) => (s.sizes && !keep.has(s.dex) ? (({ sizes: _x, ...r }) => r)(s) : s)), problems };
}

/**
 * Forms the game's search finds with "costume", by Pokedex number and base stats, where no ordinary form of that number
 * has the same stats: only Armored Mewtwo today (confirmed in the game, Dec 2026). Stats, not names, tie them to the
 * rows, as the sources name forms differently. Costumes that keep the ordinary stats (Pikachu's) change nothing for IVs.
 */
export function gameCostumes(gm) {
  const costume = new Set(gm.flatMap((t) => (t.data?.formSettings?.forms ?? []).filter((f) => f.isCostume).map((f) => f.form)));
  const stats = { costume: new Set(), plain: new Set() };
  for (const t of gm) {
    const s = t.data?.pokemonSettings, m = /^V(\d{4})_POKEMON_/.exec(t.templateId ?? '');
    if (s?.stats && m) stats[costume.has(s.form) ? 'costume' : 'plain'].add(`${+m[1]}|${s.stats.baseAttack}|${s.stats.baseDefense}|${s.stats.baseStamina}`);
  }
  return new Set([...stats.costume].filter((k) => !stats.plain.has(k)));
}

/** Marks those rows, where another form of the number is an ordinary one to tell them from. */
export function applyCostumes(species, costumes) {
  const is = (s) => !s.mega && costumes.has(`${s.dex}|${s.base.atk}|${s.base.def}|${s.base.hp}`);
  return species.map(({ costume: _c, ...s }) => (is(s) && species.some((x) => x.dex === s.dex && !x.mega && !is(x)) ? { ...s, costume: true } : s));
}

/** Pokedex numbers the game never lets a player transfer, in any form (Mew, Zygarde). */
export function gameStays(gm) {
  const any = new Map();
  for (const t of gm) {
    const s = t.data?.pokemonSettings, m = /^V(\d{4})_POKEMON_/.exec(t.templateId ?? '');
    if (s?.stats?.baseAttack && m) any.set(+m[1], !!any.get(+m[1]) || !!s.isTransferable);
  }
  return new Set([...any].filter(([, yes]) => !yes).map(([dex]) => dex));
}
/** Marks those rows. All of them at once means the game's data changed, not its rules: then none are, and it is reported. */
export function applyStays(species, stays) {
  const rows = species.map(({ stays: _s, ...s }) => (stays.has(s.dex) && !s.mega ? { ...s, stays: true } : s));
  const many = rows.filter((s) => s.stays).length > species.length / 10;
  return { species: many ? species.map(({ stays: _s, ...s }) => s) : rows, problems: many ? ['Most species look untransferable: isTransferable changed in the game data'] : [] };
}

/** The types the strings can write, as search words (each needs its word in src/data/terms.json, and a check in src/app/i18n.ts). */
export const TYPE_WORDS = ['steel', 'ghost', 'flying'];
/** What the search can tell apart about a row without its type: number, region, gender, sizes, costume. */
const lookKey = (s) => [s.dex, /_(alolan|galarian|hisuian|paldean|aqua|blaze|combat)(_|$)/.exec(s.id)?.[1] ?? '', /_female$/.test(s.id), (s.sizes ?? []).join('/'), !!s.costume].join('|');

/**
 * Keeps "types" (of TYPE_WORDS only) on every row of a Pokedex number whose forms have different stats that nothing but
 * their type tells apart in a search: Rotom's appliances, Zacian's crowned form. Everywhere else types change nothing.
 * Forms a type could tell apart, but none of TYPE_WORDS does, are reported: another word is needed.
 */
export function applyTypes(species) {
  const problems = [], keep = new Set();
  const stats = (s) => `${s.base.atk},${s.base.def},${s.base.hp}`;
  const words = (s) => TYPE_WORDS.filter((t) => s.types?.includes(t));
  const looks = new Map();
  for (const s of species) if (!s.mega) looks.set(lookKey(s), [...(looks.get(lookKey(s)) ?? []), s]);
  for (const g of looks.values()) {
    for (const a of g) for (const b of g) {
      if (stats(a) === stats(b) || !a.types?.length || !b.types?.length || a.id > b.id) continue;
      if (words(a).join() !== words(b).join()) keep.add(a.dex);
      else if ([...a.types].sort().join() !== [...b.types].sort().join()) problems.push(`${a.id} and ${b.id} differ in type (${a.types.join('/')}, ${b.types.join('/')}), but no word in TYPE_WORDS tells them apart`);
    }
  }
  return { species: species.map(({ types: _t, ...s }, i) => (keep.has(s.dex) && !s.mega ? { ...s, types: words(species[i]) } : s)), problems };
}

/** A change in which forms count as costumes: worth a look before it reaches the strings. */
export function costumeProblems(species, old) {
  if (!old?.some((s) => s.costume)) return [];
  const key = (rows) => rows.filter((s) => s.costume).map((s) => s.id).sort().join(', ');
  return key(species) === key(old) ? [] : [`costume forms with their own stats changed: was ${key(old)}; now ${key(species)}`];
}

/**
 * The whole species table from the two downloads: `gm` from the source of the stats ("pvpoke" or "game"), `game` the
 * game's own data, whichever that is. problems: reasons to refuse it. notes: worth a look, but safe.
 */
export function buildSpecies(source, gm, game, { include = {}, overrides = [] } = {}) {
  // What evolves into what, and families, always come from the game's own data.
  const edges = gameEvolutions(game);
  const raw = applyFamilies(source === 'game' ? fromGameJson(gm) : selectSpecies(fromPvpokeJson(gm), edges, include), gameFamilies(game));
  const evolved = applyEvolutions(applyOverrides(raw, overrides), edges);
  // So do the size classes of forms told apart by size (Pumpkaboo's pumpkin sizes).
  const sized = applySizes(evolved.species, gameSizes(game));
  // And the gender an evolution needs (only female Snorunt become Froslass), and which form becomes which (Burmy's cloaks).
  const detailed = applyEvolutionDetails(sized.species, gameGenderNeeds(game), gameEvolutionForms(game));
  // And the forms the search counts as costumes that have their own stats (Armored Mewtwo).
  const costumed = applyCostumes(detailed, gameCostumes(game));
  // And the types that tell forms with different stats apart (Rotom's).
  const typed = applyTypes(costumed);
  // And those the game never lets go (Mew).
  const kept = applyStays(typed.species, gameStays(game));
  return { species: kept.species, problems: evolved.problems, notes: [...sized.problems, ...typed.problems, ...kept.problems] };
}
/**
 * A species we already list that now evolves from something else, or from nothing: evolutions are added to the game, not
 * changed, so it means the source is wrong. It decides which earlier stages a string covers, so it needs a look first.
 */
export function evolutionProblems(species, old) {
  const now = new Map(species.map((s) => [s.id, s]));
  return (old ?? []).filter((o) => o.from && now.has(o.id) && now.get(o.id).from !== o.from)
    .map((o) => `${o.id}: evolved from #${o.from}, now ${now.get(o.id).from ? `from #${now.get(o.id).from}` : 'from nothing'}`);
}

/** Reasons to refuse a table that replaces the one from `old`. */
export const changeProblems = (species, old) => [...sanityProblems(species, old), ...evolutionProblems(species, old), ...genderNeedsProblems(species, old), ...costumeProblems(species, old)];

export const serialize = (species) => JSON.stringify(species).replace(/\},\{/g, '},\n{') + '\n';

/** Days a copy of the game's own data or text may go unchanged before someone should look: it normally changes every week or two. */
export const GAME_DATA_DAYS = 45;
/** A sentence about how old our source's copy of the game's data is (its upload time, in milliseconds), or null while it's recent. */
export function staleGameData(timestamp, now = Date.now()) {
  const t = Number(String(timestamp).trim());
  if (!(t > 0)) return "The game data's timestamp couldn't be read, so its age is unknown.";
  const days = Math.floor((now - t) / 86_400_000);
  return days <= GAME_DATA_DAYS ? null : `The copy of the game's data used here is ${days} days old (${new Date(t).toISOString().slice(0, 10)}). New evolutions, gender rules, sizes and forms since then are missing here.`;
}
/** The same for the game's text, which comes from another source: new names stay in English, and changed search words go unseen. */
export function staleGameText(timestamp, now = Date.now()) {
  const t = Number(String(timestamp).trim());
  if (!(t > 0)) return "The date of the game's text couldn't be read, so its age is unknown.";
  const days = Math.floor((now - t) / 86_400_000);
  return days <= GAME_DATA_DAYS ? null : `The copy of the game's text used here is ${days} days old (${new Date(t).toISOString().slice(0, 10)}). Species added since then show in English in every language, and a search word the game has changed would go unnoticed.`;
}
