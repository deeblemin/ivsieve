/**
 * The word-by-word language check. The strings are written in English and translated word by word, and a wrong word
 * can make a search select Pokémon it shouldn't (under "not", a wrong word matches everything). So each word the
 * strings can use is checked on its own, in the player's game, and the answer is kept on this device per language
 * and per word: it holds while the word in use is the one checked. Never part of a shared link. Pure, so it is unit tested.
 */
import { LANGUAGES, WORD_LIST, wordsFor } from './i18n';
import { GUARD_LABELS, isGameWord, type State } from './state';
import { keywordOf } from './translate';

export type Answer = 'ok' | 'none' | 'wrong';
/** One word's answer: the word that was checked, the answer, and whether that word was the player's own fix. */
export interface WordAnswer { as: string; s: Answer; fix?: boolean }
export type WordStore = Record<string, Record<string, WordAnswer>>; // language -> word -> answer
export const WORDS_KEY = 'ivsieve-words';

export type Group = 'Protections' | 'Regional forms' | 'Numbers and bars';
/** Every word the check can ask about: its group, sample searches (English) and what they should find. */
export const WORD_INFO: Record<string, { group: Group; samples: string[]; finds: string }> = {
  shiny: { group: 'Protections', samples: ['shiny'], finds: 'Your shiny Pokémon (different colors, with a sparkle icon)' },
  lucky: { group: 'Protections', samples: ['lucky'], finds: 'Your lucky Pokémon (from trades, with a gold background)' },
  shadow: { group: 'Protections', samples: ['shadow'], finds: 'Your Shadow Pokémon (purple flames)' },
  purified: { group: 'Protections', samples: ['purified'], finds: 'Pokémon you purified from Shadow' },
  special: { group: 'Protections', samples: ['@special'], finds: "Pokémon that know a move they can't normally learn now (Community Day, event or Elite TM moves)" },
  favorite: { group: 'Protections', samples: ['favorite'], finds: 'Pokémon you starred as favorites' },
  costume: { group: 'Protections', samples: ['costume'], finds: 'Pokémon wearing an event costume or hat' },
  xxl: { group: 'Protections', samples: ['xxl'], finds: 'Pokémon of size XXL' },
  xxs: { group: 'Protections', samples: ['xxs'], finds: 'Pokémon of size XXS' },
  background: { group: 'Protections', samples: ['background'], finds: 'Pokémon with a background (location or special)' },
  specialbackground: { group: 'Protections', samples: ['specialbackground'], finds: 'Pokémon with a special (event) background, not a location one' },
  locationbackground: { group: 'Protections', samples: ['locationbackground'], finds: 'Pokémon with a location background (a place name on their page)' },
  dynamax: { group: 'Protections', samples: ['dynamax'], finds: 'Pokémon that can Dynamax (Gigantamax ones may be included)' },
  gigantamax: { group: 'Protections', samples: ['gigantamax'], finds: 'Pokémon that can Gigantamax (G-Max)' },
  hypertraining: { group: 'Protections', samples: ['hypertraining'], finds: 'Pokémon being hyper trained right now' },
  alola: { group: 'Regional forms', samples: ['alola'], finds: 'Alolan forms (like Alolan Vulpix) and Pokémon first found in Alola (like Rowlet)' },
  galar: { group: 'Regional forms', samples: ['galar'], finds: 'Galarian forms (like Galarian Ponyta) and Pokémon first found in Galar (like Grookey)' },
  hisui: { group: 'Regional forms', samples: ['hisui'], finds: 'Hisuian forms (like Hisuian Growlithe) and Pokémon first found in Hisui (like Wyrdeer)' },
  paldea: { group: 'Regional forms', samples: ['paldea'], finds: 'Paldean forms (like Paldean Wooper) and Pokémon first found in Paldea (like Sprigatito)' },
  cp: { group: 'Numbers and bars', samples: ['cp1500-'], finds: 'Pokémon with CP 1,500 or more' },
  hp: { group: 'Numbers and bars', samples: ['hp100-', '4hp'], finds: 'First: Pokémon with 100 HP or more. Second: Pokémon whose appraisal shows a full HP bar' },
  attack: { group: 'Numbers and bars', samples: ['4attack'], finds: 'Pokémon whose appraisal shows a full attack bar' },
  defense: { group: 'Numbers and bars', samples: ['4defense'], finds: 'Pokémon whose appraisal shows a full defense bar' },
  age: { group: 'Numbers and bars', samples: ['age0-6'], finds: 'Pokémon caught in the last 7 days' },
};
const ALWAYS = ['alola', 'galar', 'hisui', 'paldea', 'cp', 'hp', 'attack', 'defense', 'age'];

/** The words a setup's strings can use, in the order asked: switched-on protections, regional forms, numbers and
 * bars, and any of the site's words in the player's own exclusions. Fixed per setup, so a finished check stays finished. */
export function wordsToAsk(st: Pick<State, 'guardsOff' | 'extraGuards'>): string[] {
  const used = new Set<string>();
  for (const [t] of GUARD_LABELS) if (!st.guardsOff.includes(t)) for (const p of t.split('&')) { const w = p.replace(/^!@?/, ''); if (w !== '#') used.add(w); }
  for (const w of ALWAYS) used.add(w);
  for (const tok of st.extraGuards.split(/[&|,:;]/)) {
    const w = keywordOf(tok.trim().toLowerCase().replace(/^!/, ''));
    if (w && WORD_LIST.some(([k]) => k === w)) used.add(w);
  }
  return Object.keys(WORD_INFO).filter((w) => used.has(w)).concat([...used].filter((w) => !(w in WORD_INFO)));
}

/** A word's answer while the word in use is still the one checked (else it needs asking again). */
export function answerOf(store: WordStore, lang: string, w: string, inUse: string): Answer | undefined {
  const a = store[lang]?.[w];
  return a && a.as === inUse ? a.s : undefined;
}

/** Where a language stands for these words: which still need an answer, which were marked wrong, which the player owns none of. */
export function standing(store: WordStore, lang: string, fixes: Record<string, string>, ask: string[]) {
  const words = wordsFor(lang, fixes);
  const open: string[] = [], wrong: string[] = [], none: string[] = [];
  for (const w of ask) {
    const a = answerOf(store, lang, w, words[w]);
    if (!a) open.push(w); else if (a === 'wrong') wrong.push(w); else if (a === 'none') none.push(w);
  }
  return { open, wrong, none, ready: !open.length && !wrong.length };
}

/** Records an answer for the word now in use. */
export function answer(store: WordStore, lang: string, w: string, s: Answer, fixes: Record<string, string>): WordStore {
  const inUse = wordsFor(lang, fixes)[w];
  return { ...store, [lang]: { ...store[lang], [w]: { as: inUse, s, ...(fixes[w] && fixes[w] !== LANGUAGES[lang]?.terms[w] ? { fix: true } : {}) } } };
}

/** The player's own fixes for a language, from their answers, so choosing it again needs no new check. */
export function playerFixes(store: WordStore, lang: string): Record<string, string> {
  const base = LANGUAGES[lang]?.terms ?? {};
  const out: Record<string, string> = {};
  for (const [w, a] of Object.entries(store[lang] ?? {})) if (a.fix && a.s !== 'wrong' && a.as !== base[w]) out[w] = a.as;
  return out;
}

/** Built-in words that changed since the player answered for them (a game update, or a fix from reports). */
export function changedSince(store: WordStore, lang: string, fixes: Record<string, string>, ask: string[]) {
  const base = LANGUAGES[lang]?.terms ?? {};
  return ask.flatMap((w) => {
    const a = store[lang]?.[w];
    return a && !fixes[w] && a.s !== 'wrong' && a.as !== base[w] ? [{ w, was: a.as, now: base[w], s: a.s }] : [];
  });
}

/** Reads the stored answers, keeping only known languages and words, and words that can be typed. */
export function parseWordStore(raw: string | null): WordStore {
  const out: WordStore = {};
  try {
    const v = JSON.parse(raw ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    for (const [lang, ws] of Object.entries(v)) {
      if (!LANGUAGES[lang] || !ws || typeof ws !== 'object') continue;
      for (const [w, a] of Object.entries(ws as Record<string, unknown>)) {
        const x = a as Partial<WordAnswer>;
        if (!(w in LANGUAGES[lang].terms) || typeof x?.as !== 'string' || !isGameWord(x.as) || !['ok', 'none', 'wrong'].includes(x.s as string)) continue;
        (out[lang] ??= {})[w] = { as: x.as, s: x.s as Answer, ...(x.fix === true ? { fix: true } : {}) };
      }
    }
  } catch { /* unreadable: start over */ }
  return out;
}

/**
 * Answers from the old check (one confirmation per language, from combined rows). Combined rows could hide a wrong
 * word behind another kind the player owned, so only languages checked word by word on a device keep every word;
 * elsewhere only the numbers and bars carry over, and protections and forms are asked again.
 */
export function fromOldConfirmations(sigs: string[], verified: Record<string, string>): WordStore {
  const out: WordStore = {};
  for (const sig of sigs) {
    const lang = sig.split(':')[0];
    if (!LANGUAGES[lang]) continue;
    const vals = sig.slice(lang.length + 1).split('|'), base = LANGUAGES[lang].terms;
    WORD_LIST.forEach(([w], i) => {
      const v = vals[i];
      if (!v || !isGameWord(v) || !(w in WORD_INFO)) return;
      if (!verified[lang] && WORD_INFO[w].group !== 'Numbers and bars') return;
      (out[lang] ??= {})[w] = { as: v, s: 'ok', ...(v !== base[w] ? { fix: true } : {}) };
    });
  }
  return out;
}

/** The site words these English strings use (what translation will look up). */
export function usedWords(texts: readonly string[], keep: ReadonlySet<string> = new Set()): Set<string> {
  const out = new Set<string>();
  for (const t of texts) for (const tok of t.split(/[&|,:;]/)) {
    const body = tok.replace(/^!/, '');
    const w = body.startsWith('#') ? null : keywordOf(body);
    if (w && WORD_LIST.some(([k]) => k === w) && !(keep.has(tok) && !(w in WORD_INFO))) out.add(w);
  }
  return out;
}
