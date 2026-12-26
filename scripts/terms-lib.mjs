// Turns the game's own text files (see game-sources.mjs) into the search words IV Sieve needs in each language.
// Only these short keywords are kept; the game's other text is not copied.

/** Game languages: the name used for our own files, and the name players see. */
export const LANGUAGES = [
  ['english', 'English'],
  ['spanish', 'Español (España)'],
  ['latinamericanspanish', 'Español (Latinoamérica)'],
  ['brazilianportuguese', 'Português (Brasil)'],
  ['german', 'Deutsch'],
  ['french', 'Français'],
  ['italian', 'Italiano'],
  ['japanese', '日本語'],
  ['korean', '한국어'],
  ['chinesetraditional', '繁體中文'],
  ['thai', 'ไทย'],
  ['russian', 'Русский'],
  ['indonesian', 'Bahasa Indonesia'],
  ['hindi', 'हिन्दी'],
  ['turkish', 'Türkçe'],
];

/**
 * Languages not offered even though their text can be read. None now: every language besides English and Spanish is offered
 * with its words marked as unchecked, and the page asks players to check each one in their game first.
 */
export const HELD_BACK = [];

/**
 * Every word IV Sieve writes, and where the game keeps its translation (first key that exists wins).
 * Symbols (! & , * # @ -), numbers and Pokédex numbers are the same in every language.
 */
export const TERM_KEYS = {
  // protections
  shiny: ['filter_key_shiny'],
  lucky: ['filter_key_lucky'],
  favorite: ['favorite_filter_group_key'],
  shadow: ['filter_key_shadow'],
  purified: ['filter_key_purified'],
  costume: ['filter_key_costume'],
  xxs: ['general_xxs'],
  xxl: ['general_xxl'],
  background: ['filter_key_any_background'],
  specialbackground: ['filter_key_special_background'],
  locationbackground: ['filter_key_location_card'],
  hypertraining: ['filter_key_hyper_training'],
  gigantamax: ['filter_key_dough'],
  dynamax: ['filter_key_bread'],
  special: ['filter_key_special_move'], // written as @special
  buddy: ['buddy_level_0', 'general_buddy'], // written with a level, as buddy0 (never been a buddy); the game has no search key for it, so this is the word for Buddy
  candyxl: ['filter_key_candyxl'],
  adventureeffect: ['filter_key_field_effect'],
  mega: ['filter_key_mega_level'], // written with a level, as mega0 (never Mega Evolved)
  // numbers and appraisal
  age: ['filter_key_age'],
  cp: ['general_cp'],
  hp: ['pokedex_sort_hp', 'general_hp'], // the sort name is the search word: Spanish "puntos de salud" works, "ps" doesn't (device test, Dec 2026)
  attack: ['filter_key_attack'],
  defense: ['filter_key_defense'],
  // regions: the search key when the game has one, otherwise the region's name
  kanto: ['filter_key_kanto', 'region_kanto', 'badge_pokedex_entries_title'],
  johto: ['filter_key_johto', 'badge_pokedex_entries_gen2_title'],
  hoenn: ['filter_key_hoenn', 'badge_pokedex_entries_gen3_title'],
  sinnoh: ['filter_key_sinnoh', 'badge_pokedex_entries_gen4_title'],
  unova: ['filter_key_unova', 'badge_pokedex_entries_gen5_title'],
  kalos: ['filter_key_kalos', 'badge_pokedex_entries_gen6_title'],
  alola: ['filter_key_alola', 'badge_pokedex_entries_gen7_title'],
  galar: ['filter_key_galar', 'badge_pokedex_entries_gen8_title'],
  hisui: ['filter_key_hisui', 'badge_pokedex_entries_gen8a_title'],
  paldea: ['filter_key_paldea', 'badge_pokedex_entries_gen9_title'],
  // genders: only for species whose males and females have their own entries (Indeedee, Oinkologne, Meowstic)
  male: ['filter_key_gender_male'],
  female: ['filter_key_gender_female'],
  // sizes: only for Pumpkaboo and Gourgeist, whose pumpkin sizes each come in their own size classes
  xs: ['general_xs'],
  xl: ['general_xl'],
  // types: they stand for "has a second charged attack" outside English (see translate.ts), and tell apart forms with different
  // stats that share a number (Rotom, Zacian): TYPE_WORDS in data-lib.mjs
  normal: ['pokemon_type_normal'],
  fighting: ['pokemon_type_fighting'],
  flying: ['pokemon_type_flying'],
  poison: ['pokemon_type_poison'],
  ground: ['pokemon_type_ground'],
  rock: ['pokemon_type_rock'],
  bug: ['pokemon_type_bug'],
  ghost: ['pokemon_type_ghost'],
  steel: ['pokemon_type_steel'],
  fire: ['pokemon_type_fire'],
  water: ['pokemon_type_water'],
  grass: ['pokemon_type_grass'],
  electric: ['pokemon_type_electric'],
  psychic: ['pokemon_type_psychic'],
  ice: ['pokemon_type_ice'],
  dragon: ['pokemon_type_dragon'],
  dark: ['pokemon_type_dark'],
  fairy: ['pokemon_type_fairy'],
  // optional protections
  traded: ['filter_key_traded'],
};

/**
 * The game's other search words (keys "filter_key_…"), looked at and not used. One that is in neither list is new to the game: the
 * daily refresh opens an issue, as it may be a kind of Pokémon worth protecting. Once decided, put its key here or in TERM_KEYS.
 */
export const NOT_USED = [
  'baby', 'bread_move_a', 'bread_move_b', 'bread_move_c', 'can_evolve_with_trading', 'candy_km', 'caught_in_party', 'count', 'day', 'defender',
  'distance', 'evolve_mega', 'evolve_to_new', 'evolve_with_item', 'evolve_with_quest', 'evolvemega', 'fusion', 'gbl', 'gender_none', 'has_duplicate',
  'hatched', 'legendary', 'location_card_old', 'mythical', 'night', 'photobomb', 'raid', 'raid_ex', 'raid_mega', 'raid_primal', 'raid_remote',
  'research', 'rocket', 'ultra_beast', 'ultra_beasts', 'year',
  // New in November and December 2026, tried in the game on 26 December. The first finds Pokémon whose background can be shown on the player's
  // profile, and "background" finds those too, so "!background" keeps them. The others found nothing yet.
  'profile_background', 'event', 'language_tag', 'more_than', 'new_pokedex_entry',
].map((k) => `filter_key_${k}`);

/** The game's text file is a flat [key, value, key, value, ...] list. */
export function textMap(json) {
  const d = json.data;
  const m = new Map();
  for (let i = 0; i + 1 < d.length; i += 2) m.set(d[i], d[i + 1]);
  return m;
}

/** Search words for one language, plus notes on anything that needs a closer look on a device. */
export function termsFor(map) {
  const terms = {};
  const notes = [];
  const fromName = [];
  for (const [word, keys] of Object.entries(TERM_KEYS)) {
    const key = keys.find((k) => map.has(k) && String(map.get(k)).trim() !== '');
    if (!key) { notes.push(`${word}: no translation found`); continue; }
    const v = String(map.get(key)).trim().toLowerCase();
    terms[word] = v;
    if (key !== keys[0]) fromName.push(word);
    if (/[\s,&:;|!#@*+-]/.test(v)) notes.push(`${word}: "${v}" contains a space or symbol the search may read differently`);
    if (/[\ue000-\uf8ff]/u.test(v)) notes.push(`${word}: uses the game's private font codes, so it can't be typed as written`);
    if (/^\?+$/.test(v)) notes.push(`${word}: placeholder text`);
  }
  // Two words that translate the same would be indistinguishable in search.
  const seen = new Map();
  for (const [w, v] of Object.entries(terms)) {
    if (seen.has(v) && !(w === 'hp')) notes.push(`${w} and ${seen.get(v)} are both "${v}"`);
    seen.set(v, w);
  }
  // Some copies of the game's text hold Thai and Hindi in the game's own font encoding, not in the letters people type.
  const blocked = notes.some((n) => n.includes('private font codes'));
  return { terms, notes, fromName, blocked };
}

/** What differs between the search words the site uses in one language (terms.json) and those in the game's text now, a line for each. */
export function changedWords(language, ours, now) {
  const say = (v) => (v === undefined ? 'nothing' : `\`${v}\``);
  return [...new Set([...Object.keys(ours), ...Object.keys(now)])].filter((w) => ours[w] !== now[w])
    .map((w) => `${language}, the word for "${w}": the site writes ${say(ours[w])}, the game's text now has ${say(now[w])}`);
}

/** Search words in the game's English text that nobody has looked at yet, a line for each. */
export function newWords(english) {
  const known = new Set([...Object.values(TERM_KEYS).flat(), ...NOT_USED]);
  return [...english].filter(([k]) => k.startsWith('filter_key_') && !known.has(k)).map(([k, v]) => `New in the game: \`${v}\` (\`${k}\`)`);
}
