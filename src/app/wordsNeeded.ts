/* The words this setup's strings use in the game language, and whether the player has checked them. */
import { costumeOf, genderOf, sizesOf, SPECIES, storageForm, type SpeciesRow } from '../data';
import { isTrusted, readWords } from './device';
import { markField } from './dom';
import { badWords, langNow, meaningOf } from './gameLang';
import { ADDED_SINCE, langName, LANGUAGES, phoneLang, twinWord, WORD_LIST, wordsFor } from './i18n';
import { byId, hasMega } from './plan';
import { state } from './session';
import { answerOf, changedSince, standing, WORD_INFO, wordProblem, wordsToAsk } from './wordCheck';

const formWords = () => {
  // Strings for all species name numbers, never forms.
  const rows = (state.all ? [] : state.targets).map((t) => byId.get(t.species)).filter((s): s is SpeciesRow => !!s);
  // The Mega Evolved protection is written for species with a Mega, and lets Shadow ones through by name when those are sorted.
  const mega = !state.guardsOff.includes('mega0') && hasMega(state);
  return [...(mega ? ['mega', ...(state.guardsOff.includes('!shadow') ? ['shadow'] : [])] : []), ...(rows.some((s) => genderOf(s)) ? ['male', 'female'] : []), ...(rows.some((s) => sizesOf(s)) ? ['xxs', 'xs', 'xl', 'xxl'] : []), ...(rows.some((s) => costumeOf(storageForm(s))) ? ['costume'] : []),
    ...new Set(rows.flatMap((s) => (storageForm(s).types ? SPECIES.filter((x) => x.dex === storageForm(s).dex).flatMap((x) => x.types ?? []) : [])))];
};

export const askNow = () => wordsToAsk(state, formWords());
/** The site's words this setup doesn't use. */
export const extraNow = () => { const ask = new Set(askNow()); return Object.keys(WORD_INFO).filter((w) => !ask.has(w)); };
/** The open setup's words that differ from a language's defaults: the player's own fixes. */
export const fixesIn = (lang: string) => WORD_LIST.map(([w]) => w).filter((w) => state.words[w] && state.words[w] !== LANGUAGES[lang]?.terms[w]);
export const englishFixes = () => fixesIn('english');
/** Whether the open setup changes any of its language's default words (only then is there anything to reset). */
export const hasFixes = () => { const base = LANGUAGES[langNow()].terms; return Object.entries(state.words).some(([w, v]) => v && v !== base[w]); };
/** English with the game's own words: nothing to check, or to say about the language. */
export const plainEnglish = () => langNow() === 'english' && !englishFixes().length;
export const wordIn = (lang: string, w: string) => wordsFor(lang, state.words)[w] ?? w;
/** "shiny (variocolor)" */
export const wordNames = (lang: string, ws: string[]) => ws.map((w) => `${meaningOf(w)} (${wordIn(lang, w)})`).join(', ');
/** A word changed from the default (the player's or a link's fix): it is always checked on this device. */
export const isFix = (lang: string, w: string) => !!state.words[w] && state.words[w] !== LANGUAGES[lang]?.terms[w];
/** English words are built in and checked on a device, so only a word the player changed must be checked there. */
export const gateWords = () => {
  if (langNow() !== 'english') return askNow();
  const store = readWords(), fixes = englishFixes();
  return askNow().filter((w) => fixes.includes(w) || answerOf(store, 'english', w, wordIn('english', w)) === 'wrong'); // a word marked as not working holds the strings back too
};

/** A trusted language with a regional twin (Español for Spain) needs one word checked, unless the phone is set to exactly that one. */
const twinCheck = (lang: string): string | undefined =>
  isTrusted(lang) && !(/-/.test(navigator.language ?? '') && phoneLang(navigator.language) === lang) ? twinWord(lang, gateWords())?.word : undefined;

/** What holds the strings back (in English, only changed words; in a language used without checking, only fixes and words marked wrong). */
export const langStanding = () => {
  const lang = langNow(), st = standing(readWords(), lang, state.words, gateWords());
  if (!isTrusted(lang)) return { ...st, unchecked: [] as string[] };
  const changed = new Set(changedSince(readWords(), lang, state.words, gateWords()).map((c) => c.w));
  const twin = twinCheck(lang);
  const mustAsk = (w: string) => w === twin || isFix(lang, w) || changed.has(w) || !!ADDED_SINCE[lang]?.includes(w);
  const unchecked = st.open.filter((w) => !mustAsk(w));
  const open = st.open.filter(mustAsk);
  return { ...st, open, unchecked, ready: !open.length && !st.wrong.length };
};

/** Progress over every word asked about (in English the rest are optional). */
export const progress = () => standing(readWords(), langNow(), state.words, askNow());
/** "A changed word needs checking: shiny (glossy). Marked as not working: lucky (lucky)": never one for the other. */
function leftSay(lang: string, kind: string, { open, wrong }: { open: string[]; wrong: string[] }, short = true): string {
  const named = (ws: string[]) => (short && ws.length > 6 ? '' : `: ${wordNames(lang, ws)}`);
  return [
    open.length ? `${open.length === 1 ? `A ${kind} word needs` : `${open.length} ${kind} words need`} checking${named(open)}` : '',
    wrong.length ? `${wrong.length > 6 ? `${wrong.length} words marked` : 'Marked'} as not working${named(wrong)}` : '',
  ].filter(Boolean).join('. ');
}

export const leftText = () => {
  if (langNow() === 'english') {
    const g = langStanding(), n = g.open.length + g.wrong.length;
    if (n) return leftSay('english', 'changed', g, false);
    const done = askNow().length - progress().open.length - progress().wrong.length;
    return done ? `${done} of ${askNow().length} words checked (optional in English)` : 'Built in, and checked on a device. Checking is optional.';
  }
  if (isTrusted(langNow())) {
    const g = langStanding(), n = g.open.length + g.wrong.length;
    const added = g.open.filter((w) => ADDED_SINCE[langNow()]?.includes(w) && !isFix(langNow(), w)).length;
    const twin = twinCheck(langNow());
    if (twin && g.open.includes(twin) && n === 1) return `One word needs checking, to tell ${langName(langNow())} from the game's other version: ${wordNames(langNow(), [twin])}`;
    const kind = twin && g.open.includes(twin) ? 'new or changed' : !added ? 'changed' : added === g.open.length ? 'new' : 'new or changed';
    if (n) return leftSay(langNow(), kind, g);
    const done = askNow().length - g.unchecked.length;
    return done ? `${done} of ${askNow().length} words checked (optional, as in English)` : 'No words checked on this device yet (optional)';
  }
  const st = progress(); const n = st.open.length + st.wrong.length; return n ? `${n} of ${askNow().length} words left to check` : `All ${askNow().length} words checked`;
};

/** The word in use was answered for: one typed over it that can't be read is dropped. */
export function forgetTyped(w: string) {
  const el = document.querySelector<HTMLInputElement>(`[data-word="${w}"]`);
  if (!badWords.delete(w) || !el) return;
  el.value = state.words[w] ?? '';
  markField(el, null);
}

/** The one way a typed word is taken. One refused before may be fine now: it was the word for this meaning, for example. */
export function takeWord(w: string, v: string) {
  if (v && v !== LANGUAGES[langNow()].terms[w]) state.words[w] = v; else delete state.words[w];
  for (const other of [...badWords.keys()]) {
    const el = document.querySelector<HTMLInputElement>(`[data-word="${other}"]`);
    if (!el || !badWords.has(other)) continue;
    const typed = el.value.trim().toLowerCase(), problem = wordProblem(typed, other, langNow(), state.words);
    if (markField(el, problem)) badWords.set(other, problem!); else { badWords.delete(other); takeWord(other, typed); }
  }
}
