/**
 * The word-by-word language check. The strings are written in English and translated word by word, and a wrong word
 * can make a search select Pokémon it shouldn't (under "not", a wrong word matches everything). So each word the
 * strings can use is checked on its own, in the player's game, and the answer is kept on this device per language
 * and per word: it holds while the word in use is the one checked. Never part of a shared link. Pure, so it is unit tested.
 */
import { LANGUAGES, WORD_INFO, WORD_LIST, wordsFor } from './i18n';
import { hasOwn } from './own';
import { GUARD_LABELS, isGameWord, ownTerms, type State } from './state';
import { keywordsOf } from './translate';

export type Answer = 'ok' | 'none' | 'wrong';

/** What is wrong with a word typed as the fix for `w`, or null. Says which rule it breaks, and catches a word that is
 * already the one for another meaning (the strings would then search for the wrong thing). */
export function wordProblem(v: string, w: string, lang: string, fixes: Record<string, string>): string | null {
  if (!v || isGameWord(v)) {
    // An empty field means the default word, which the player may have given to another meaning meanwhile.
    const word = v || (LANGUAGES[lang]?.terms[w] ?? ''), now = v ? wordsFor(lang, fixes) : fixes;
    const other = WORD_LIST.find(([k]) => k !== w && now[k] === word);
    return other ? `“${word}” is already the word for ${other[1]}. Each meaning needs its own word.` : null;
  }
  if (/^-|-$/.test(v)) return "A word can't start or end with -. Hyphens only go inside a word.";
  if (v.startsWith("+")) return "A word can't start with +: the game reads that as a search for a family.";
  return "Letters only: search symbols such as , & ! * and digits can't be part of a word.";
}
/** One word's answer: the word that was checked, the answer, whether that word was the player's own fix, and every
 * word for it marked as not working on this device (so going back to one of those, by reset or a link, can't slip
 * through unchecked). */
export interface WordAnswer { as: string; s: Answer; fix?: boolean; bad?: string[] }
export type WordStore = Record<string, Record<string, WordAnswer>>; // language -> word -> answer
export const WORDS_KEY = 'ivsieve-words';

export { WORD_INFO, type Group } from './i18n';
const ALWAYS = ['alola', 'galar', 'hisui', 'paldea', 'cp', 'hp', 'attack', 'defense', 'age'];

/** The words a setup's strings can use, in the order asked: switched-on protections, regional forms, numbers and
 * bars, genders and sizes for species told apart by them (Indeedee, Pumpkaboo), and any of the site's words in the player's own exclusions.
 * Fixed per setup, so a finished check stays finished. */
export function wordsToAsk(st: Pick<State, 'guardsOff' | 'guardsOn' | 'extraGuards'>, formWords: readonly string[] = []): string[] {
  const used = new Set<string>(formWords); // genders and sizes, for species whose entries are told apart by them
  // The Mega word is only written for species that have a Mega, so the caller adds it (formWords) for those alone.
  for (const [t] of GUARD_LABELS) if (t !== 'mega0' && !st.guardsOff.includes(t)) for (const w of usedWords([t])) used.add(w);
  for (const w of ALWAYS) used.add(w);
  for (const w of usedWords(ownTerms(st))) used.add(w);
  return Object.keys(WORD_INFO).filter((w) => used.has(w)).concat([...used].filter((w) => !(w in WORD_INFO)));
}

/** A word's answer while the word in use is still the one checked (else it needs asking again). */
export function answerOf(store: WordStore, lang: string, w: string, inUse: string): Answer | undefined {
  const a = store[lang]?.[w];
  if (!a) return undefined;
  if (a.as === inUse) return a.s;
  return a.bad?.includes(inUse) ? 'wrong' : undefined; // marked as not working here before: still wrong until checked again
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
  const prev = (store[lang]?.[w]?.bad ?? []).filter((x) => x !== inUse);
  const bad = s === 'wrong' ? [...prev, inUse].slice(-8) : prev;
  return { ...store, [lang]: { ...store[lang], [w]: { as: inUse, s, ...(fixes[w] && fixes[w] !== LANGUAGES[lang]?.terms[w] ? { fix: true } : {}), ...(bad.length ? { bad } : {}) } } };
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
        if (!hasOwn(LANGUAGES[lang].terms, w) || typeof x?.as !== 'string' || !isGameWord(x.as) || !['ok', 'none', 'wrong'].includes(x.s as string)) continue;
        const bad = Array.isArray(x.bad) ? x.bad.filter((b): b is string => typeof b === 'string' && isGameWord(b)).slice(-8) : [];
        (out[lang] ??= {})[w] = { as: x.as, s: x.s as Answer, ...(x.fix === true ? { fix: true } : {}), ...(bad.length ? { bad } : {}) };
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

/** The site words these English strings, or terms the player typed, use (what translation will look up). */
export function usedWords(texts: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts) for (const tok of t.split(/[&|,:;]/)) {
    const body = tok.trim().toLowerCase().replace(/^!/, '');
    if (body.startsWith('#')) continue; // tags are the player's own words
    for (const w of keywordsOf(body)) if (WORD_LIST.some(([k]) => k === w)) out.add(w);
  }
  return out;
}
