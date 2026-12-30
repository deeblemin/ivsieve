/**
 * A link carries the sharer's whole setup, including settings that describe the sharer rather than whoever opens
 * it: their device's paste limit, whether their catches were powered up, the protections they chose to switch off.
 * The paste limit is always this device's own (len), with no note, since a link can't change it. Opened by someone
 * else (it matches none of their saved setups), "never powered up" goes back to the safe default, and
 * the page lists what changed, which protections the link switches off (the owner chose to carry those over), and
 * its game language with any word fixes, which this device must confirm before strings in it appear. Pure, so it is unit tested.
 */
import { LANGUAGES, VERIFIED, WORD_LIST, langName, langSig, usableLang, wordsFor } from './i18n';
import { n } from './num';
import { ANDROID_SAFE, GUARD_LABELS, SPECIAL_LABELS, example, typedTerms, type State } from './state';

/** Whether protections a link switched off are switched back on (the owner chose this; false only lists them). */
export const RESET_PROTECTIONS = false;

export const KEEPS: [key: 'keepHundo' | 'keepFunctional' | 'keepNundo', label: string][] = [
  ['keepHundo', 'Hundos'], ['keepFunctional', 'Functional hundos'], ['keepNundo', 'Nundos'],
];
/** "Favorited" as "favorited" mid-sentence; XXL and Dynamax stay as they are. */
export const lowerFirst = (l: string) => (/^(?:[A-Z]{2}|Dynamax|Gigantamax)/.test(l) ? l : l[0].toLowerCase() + l.slice(1));
/** "A", "A and B", "A, B and C". */
export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

type Lang = Pick<State, 'lang' | 'words'>;
/** When the link's game language differs from the one this device's player already uses: both, and which is on. */
export interface LangChoice { link: Lang; own: Lang; using: 'own' | 'link'; guess?: boolean } // guess: own is the phone's language, for someone new
export interface Adjusted { state: State; changed: string[]; carried: string[]; off: string[]; lang?: LangChoice; from: LinkFacts }
/** What the link held, and whether the player already had a game language: which lines are still true depends on it (see noteLines). */
interface LinkFacts { lang: string; typed: string; own: boolean }

const FRESH_OFF = '"Never powered up" is off. Turn it on only if it is true of your own catches.';
const TRANSLATE = 'This link has custom exclusions that may need translating for your game. Please review them under What to keep.';
const NO_LANG = "This link's game language isn't one this page has, so it was left out.";
/** The link's game language and words, now this device's too. */
const carriedLine = (now: Lang, own: boolean) => {
  const line = langLine(now);
  return line === 'Strings are in English.' ? [] : [`${line}${own ? '' : ' This is now your game language on this device; change it under This device.'}`];
};
/** The note's lines that are true of the settings as they are now: one goes once what it is about was changed. */
export function noteLines({ changed, carried, off, from }: Adjusted, now: State): string[] {
  const holds = (x: string) => (x === FRESH_OFF ? !now.fresh : x === TRANSLATE ? typedTerms(now.extraGuards) === from.typed && !(from.own && now.lang === from.lang) : true);
  return [...changed.filter(holds), ...offNote(off, now), ...(carried.length && now.lang === from.lang ? carriedLine(now, from.own) : [])];
}

/** What the settings leave unprotected though the defaults protect it, by name. */
export const unprotected = (st: State): string[] => [
  ...GUARD_LABELS.filter(([t]) => st.guardsOff.includes(t)).map(([, label]) => label.replace(/ \(.*\)$/, '')),
  ...KEEPS.filter(([k]) => !st[k]).map(([, label]) => label),
  ...SPECIAL_LABELS.filter(([k]) => st.all?.sort.includes(k)).map(([, label]) => label),
];
/** The note on protections a link turned off, for those still off in the settings as they are now. */
export function offNote(off: string[], now: State): string[] {
  const still = unprotected(now).filter((x) => off.includes(x));
  return still.length ? [`This link turns off protection for ${list(still)}. Turn it back on under What to keep unless you mean to transfer them.`] : [];
}

/** The link's game language in a sentence, with each word fix it carries. */
export function langLine({ lang, words }: Lang): string {
  const base = LANGUAGES[lang]?.terms ?? {};
  const fixes = WORD_LIST.filter(([w]) => words[w] && words[w] !== base[w]).map(([w, meaning]) => `${meaning} as "${words[w]}"`);
  if (lang === 'english') return fixes.length ? `Strings are in English, with ${fixes.length === 1 ? 'a word' : `${fixes.length} words`} changed from the default words: ${list(fixes)}. They are used once you check them under This device on this device.` : 'Strings are in English.';
  return `Strings are in ${langName(lang)}${fixes.length ? `, with ${fixes.length === 1 ? 'a word' : `${fixes.length} words`} changed from the default words: ${list(fixes)}` : ''}. ${VERIFIED[lang] && !fixes.length ? "Use them only if that is your game's language." : 'They appear once you check its words under This device on this device.'}`;
}

/** How the link's words differ from the player's own, same language: "HP as “ps” (you use “puntos de salud”)",
 * or, past two words, just which words ("3 words: HP, attack bar +1"). */
export function wordDiff(link: Lang, own: Lang): string {
  const mine = wordsFor(own.lang, own.words), theirs = wordsFor(link.lang, link.words);
  const diff = WORD_LIST.filter(([w]) => theirs[w] !== mine[w]);
  if (diff.length > 2) return `changes ${diff.length} words: ${list(diff.map(([, m]) => m))}`;
  return `writes ${list(diff.map(([w, m]) => `${m} as “${theirs[w]}” (you use “${mine[w]}”)`))}`;
}

/** The settings from a link, made safe for a player they may not describe, with plain sentences about what changed.
 * own: the game language this device's player already uses, if any (kept, with the link's offered as a choice).
 * phone: the game language the phone's own language suggests, offered to someone new in place of the link's. */
export function adjustForNewcomer(input: State, own?: Lang, resetProtections = RESET_PROTECTIONS, len: number = ANDROID_SAFE, phone?: string): Adjusted {
  const st: State = JSON.parse(JSON.stringify(input));
  const changed: string[] = [];
  const carried: string[] = [];
  if (usableLang(st.lang) !== st.lang) {
    st.lang = own?.lang ?? 'english'; st.words = { ...own?.words };
    changed.push(NO_LANG);
  }
  const from: LinkFacts = { lang: st.lang, typed: typedTerms(st.extraGuards), own: !!own };
  if (st.fresh) {
    st.fresh = false;
    changed.push(FRESH_OFF);
  }
  st.maxLen = len; // the device's own: a link never changes it
  // Whatever the sharer typed is in their game's words, or in English: only the player can tell whether it works in theirs.
  if (from.typed.trim() && (own?.lang ?? phone ?? st.lang) !== st.lang) changed.push(TRANSLATE);
  const off = unprotected(st);
  if (off.length && resetProtections) {
    const def = example();
    st.guardsOff = def.guardsOff;
    for (const [k] of KEEPS) st[k] = def[k];
    if (st.all) st.all.sort = [];
    changed.push(`Protection is back on for ${list(off)}. The link had switched it off: change it under What to keep if you mean to.`);
  }
  // Word fixes come with the language: strings in it stay hidden until this device runs the language check on
  // these exact words, and that check catches a wrong word for any kind the player owns (a wrong word for a kind
  // they own none of can't select anything). So they are kept, and each one is listed.
  const link: Lang = { lang: st.lang, words: st.words };
  if (own && langSig(own.lang, own.words) !== langSig(link.lang, link.words)) {
    // The player already uses another language (their game's): keep it, and offer the link's instead.
    st.lang = own.lang; st.words = { ...own.words };
    return { state: st, changed, carried, off, from, lang: { link, own: { lang: own.lang, words: { ...own.words } }, using: 'own' } };
  }
  if (!own && phone && st.lang !== 'english' && phone !== st.lang) return { state: st, changed, carried, off, from, lang: { link, own: { lang: phone, words: {} }, using: 'link', guess: true } };
  carried.push(...carriedLine(link, !!own));
  return { state: st, changed, carried, off, from };
}
