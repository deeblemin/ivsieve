// Species names in each game language, from the game's own text (see game-sources.mjs).
// Only names are kept: the base name of each Pokédex number and the label of each form we list.

const REGION_HEADER = { Alolan: 'alola_pokedex_header', Galarian: 'galarian_pokedex_header', Hisuian: 'hisuian_pokedex_header', Paldean: 'paldean_pokedex_header' };
/** The game keeps Mega and Primal names whole, under the species' number and a form number. */
const MEGA_KEY = { Mega: '0001', 'Mega X': '0002', 'Mega Y': '0003', Primal: '0004' };
/** Rows whose game form isn't their id in upper case. */
const FORM_OVERRIDES = { mewtwo_armored: 'MEWTWO_A', zygarde: 'ZYGARDE_FIFTY_PERCENT', zygarde_10: 'ZYGARDE_TEN_PERCENT', oricorio_pom_pom: 'ORICORIO_POMPOM' };
/** Labels the game keeps under one shared key. */
const LABEL_KEYS = { Male: 'form_male', Female: 'form_female' };

const pad = (dex) => String(dex).padStart(4, '0');
const labelOf = (name) => /\(([^)]*)\)$/.exec(name)?.[1];
/**
 * "FORMA DE HISUI" (the game writes this one header in capitals): cased like another region header in the same
 * language, word by word ("Forma de Paldea" gives "Forma de Hisui", "Paldea-Form" gives "Hisui-Form").
 */
export function caseLike(v, like, locale) {
  if (v !== v.toLocaleUpperCase(locale) || v === v.toLocaleLowerCase(locale) || !like) return v;
  const parts = like.split(/([\s-]+)/);
  return v.split(/([\s-]+)/).map((w, i) => {
    const p = parts[i] ?? '';
    const low = w.toLocaleLowerCase(locale);
    return p && p[0] === p[0].toLocaleUpperCase(locale) && p[0] !== p[0].toLocaleLowerCase(locale) ? low.charAt(0).toLocaleUpperCase(locale) + low.slice(1) : low;
  }).join('');
}

/** Each form's id in the game master, by Pokédex number: V0487_POKEMON_GIRATINA_ALTERED gives 487 -> GIRATINA_ALTERED. */
export function gameForms(gm) {
  const out = new Map();
  for (const t of gm) {
    const m = /^V(\d{4})_POKEMON_(.+)$/.exec(t.templateId ?? '');
    if (!m || !t.data?.pokemonSettings) continue;
    const dex = +m[1];
    if (!out.has(dex)) out.set(dex, new Set());
    out.get(dex).add(m[2]);
  }
  return out;
}

/** The game form of one of our rows, if the game master has one that matches. */
function gameForm(row, forms) {
  const have = forms.get(row.dex);
  if (!have) return undefined;
  const id = row.id.toUpperCase();
  for (const c of [FORM_OVERRIDES[row.id], id, id.replace(/_ALOLAN$/, '_ALOLA').replace(/_PALDEAN$/, '_PALDEA'), id.replace(/^TAUROS_/, 'TAUROS_PALDEA_')]) if (c && have.has(c)) return c;
  return undefined;
}

/**
 * How each row is named, found from the English text: [kind, key], where kind is 'base' (the species name alone),
 * 'whole' (the game names the form whole: "Mega Venusaur", "Black Kyurem") or 'label' (species name plus this label).
 * Rows missing here keep their English name in every language.
 */
export function nameKeys(rows, forms, en) {
  const keys = {};
  const missing = [];
  for (const r of rows) {
    const baseKey = `pokemon_name_${pad(r.dex)}`;
    const base = en.get(baseKey);
    const label = labelOf(r.name);
    if (!base) { missing.push(r.id); continue; }
    if (!label || r.id === 'mime_jr') { keys[r.id] = ['base', baseKey]; continue; } // "Mime (Jr)" is pvpoke's spelling of Mime Jr.
    if (MEGA_KEY[label]) {
      const k = `${baseKey}_${MEGA_KEY[label]}`;
      if (en.get(k)) keys[r.id] = ['whole', k]; else missing.push(r.id);
      continue;
    }
    const region = REGION_HEADER[label];
    if (region) { if (en.get(region)) keys[r.id] = ['label', region]; else missing.push(r.id); continue; }
    const f = gameForm(r, forms)?.toLowerCase();
    const own = f?.replace(/^[a-z]+_/, '');
    const k = [LABEL_KEYS[label], f && `form_${f}`, own && `form_${own}`, own && `form_${own}_cloak`].find((x) => x && en.get(x)?.trim());
    if (!k) { missing.push(r.id); continue; }
    // "Black Kyurem", "Wash Rotom": the form's text already names the species.
    keys[r.id] = [en.get(k).toLowerCase().includes(base.toLowerCase()) ? 'whole' : 'label', k];
  }
  return { keys, missing };
}

/**
 * One language's names: b = species name by Pokédex number, w = whole names by id, l = form labels by id.
 * A row whose text is missing in this language is left out, so it shows in English. So are species the game gives one and
 * the same name (Hindi calls both Gimmighoul and Gholdengo "गोल्डनगो"): typing it could pick the wrong one.
 */
export function namesFor(rows, keys, text, locale) {
  const b = {}, w = {}, l = {};
  const like = text.get('paldean_pokedex_header')?.trim();
  for (const r of rows) {
    const k = keys[r.id];
    if (!k) continue;
    const base = text.get(`pokemon_name_${pad(r.dex)}`)?.trim();
    if (!base) continue;
    if (k[0] === 'base') b[r.dex] = base;
    else {
      const v = text.get(k[1])?.trim();
      if (!v) continue;
      b[r.dex] = base;
      if (k[0] === 'whole') w[r.id] = v; else l[r.id] = caseLike(v, like, locale);
    }
  }
  const uses = new Map();
  for (const v of Object.values(b)) uses.set(v, (uses.get(v) ?? 0) + 1);
  for (const [dex, v] of Object.entries(b)) if (uses.get(v) > 1) delete b[dex];
  return { b, w, l };
}

/** The name a row gets from one language's tables (what the page does at run time, here for checking). */
export function nameOf(row, names) {
  if (names.w[row.id]) return names.w[row.id];
  const base = names.b[row.dex];
  if (!base) return undefined;
  const label = names.l[row.id];
  if (label) return `${base} (${label})`;
  return labelOf(row.name) && row.id !== 'mime_jr' ? undefined : base;
}
