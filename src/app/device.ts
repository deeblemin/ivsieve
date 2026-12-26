/* What belongs to the device rather than to a setup, kept in its storage: the game language with the player's word fixes, the paste
   limit, the answers in the word check, and questions answered once. Where storage is unavailable, each lasts for the visit. */
import { VERIFIED } from './i18n';
import { clampLen, migrate } from './state';
import { WORDS_KEY, fromOldConfirmations, parseWordStore, playerFixes, type WordStore } from './wordCheck';

/* ---------- the game language ---------- */
export const LANG_KEY = 'ivsieve-lang';
/** The player's game language and word fixes on this device; chosen is false until they pick one or follow a link.
 * fixes keeps each language's own fixes, so switching to another language for a while loses none. Links carry only
 * the language in use and its fixes. */
export interface DeviceLang { lang: string; words: Record<string, string>; chosen: boolean; fixes?: Record<string, Record<string, string>> }
let sessionLang: DeviceLang | null = null; // in case storage is unavailable
export function readDeviceLang(): DeviceLang | null {
  if (sessionLang) return sessionLang;
  try {
    const v = JSON.parse(localStorage.getItem(LANG_KEY) ?? 'null');
    if (!v || typeof v !== 'object' || typeof v.lang !== 'string') return null;
    const m = migrate({ lang: v.lang, words: v.words }); // the same checks as any settings: known language, typeable words
    const fixes: Record<string, Record<string, string>> = {};
    if (v.fixes && typeof v.fixes === 'object') for (const [l, ws] of Object.entries(v.fixes).slice(0, 40)) { const f = migrate({ lang: l, words: ws }); if (f.lang === l && Object.keys(f.words).length) fixes[l] = f.words; }
    return { lang: m.lang, words: m.words, chosen: v.chosen !== false, fixes };
  } catch { return null; }
}

/** whole: exactly this, as it was before (Undo), rather than on top of the fixes kept for other languages. */
export function writeDeviceLang(d: DeviceLang, whole = false) {
  const fixes = { ...(whole ? {} : readDeviceLang()?.fixes ?? {}), ...d.fixes };
  if (Object.keys(d.words).length) fixes[d.lang] = { ...d.words }; else delete fixes[d.lang];
  d = { ...d, fixes };
  try { localStorage.setItem(LANG_KEY, JSON.stringify(d)); sessionLang = null; } catch { sessionLang = d; }
}

/* ---------- characters per paste (it is the device that cuts a long paste) ---------- */
export const LEN_KEY = 'ivsieve-max-len';
let sessionLen: number | null = null; // in case storage is unavailable
/** The paste limit as set on this device (null: not yet). */
export function storedLen(): number | null {
  if (sessionLen !== null) return sessionLen;
  try { const v = localStorage.getItem(LEN_KEY); return v === null ? null : clampLen(Number(v)); } catch { return null; }
}
export function writeDeviceLen(len: number) {
  try { localStorage.setItem(LEN_KEY, String(len)); sessionLen = null; } catch { sessionLen = len; }
}

/* ---------- the word check ---------- */
const OK_KEY = 'ivsieve-langok'; // the old one-confirmation-per-language check, read once to carry answers over
let sessionWords: WordStore | null = null; // in case storage is unavailable (private browsing, sandboxed frames)
/** This device's answers in the word-by-word check. Kept on the device only, never in a shared link. */
export function readWords(): WordStore {
  if (sessionWords) return sessionWords;
  try {
    const st = parseWordStore(localStorage.getItem(WORDS_KEY));
    const old = localStorage.getItem(OK_KEY);
    if (old !== null) {
      let sigs: unknown = [];
      try { sigs = JSON.parse(old); } catch { /* unreadable */ }
      const carried = fromOldConfirmations(Array.isArray(sigs) ? sigs.filter((x): x is string => typeof x === 'string') : [], VERIFIED);
      for (const [lang, ws] of Object.entries(carried)) st[lang] = { ...ws, ...st[lang] };
      localStorage.setItem(WORDS_KEY, JSON.stringify(st));
      localStorage.removeItem(OK_KEY);
    }
    return st;
  } catch { return {}; }
}

export function writeWords(st: WordStore) {
  try { localStorage.setItem(WORDS_KEY, JSON.stringify(st)); sessionWords = null; } catch { sessionWords = st; }
}

try { sessionStorage.removeItem('ivsieve-checkcounts'); localStorage.removeItem('ivsieve-langcheck'); } catch { /* counts from the old checks */ }
/** The player's own word fixes for a language, so choosing it again needs no new check. */
export const confirmedWords = (lang: string) => readDeviceLang()?.fixes?.[lang] ?? playerFixes(readWords(), lang);

/** Languages checked word by word on a device are used like English: their default words need no check here, unless
 * the player chose to check them on this device (kept in this list). */
export const CHECK_HERE_KEY = 'ivsieve-check-here';
let sessionCheckHere: string[] | null = null;
export const checkHere = (): string[] => { if (sessionCheckHere) return sessionCheckHere; try { const v = JSON.parse(localStorage.getItem(CHECK_HERE_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
export function setTrusted(lang: string, on: boolean) {
  const next = [...checkHere().filter((x) => x !== lang), ...(on ? [] : [lang])];
  try { localStorage.setItem(CHECK_HERE_KEY, JSON.stringify(next)); sessionCheckHere = null; } catch { sessionCheckHere = next; }
}

export const canTrust = (lang: string) => lang !== 'english' && !!VERIFIED[lang];
export const isTrusted = (lang: string) => canTrust(lang) && !checkHere().includes(lang);

/* ---------- questions asked once ---------- */
/** Questions this device's player already answered with "yes, as it is", kept so they are asked once. */
function answered(key: string) {
  const known = new Set<string>(); // and for this visit, in case storage is unavailable
  const read = () => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); if (Array.isArray(v)) v.forEach((x) => typeof x === 'string' && known.add(x)); } catch { /* this visit only */ } return known; };
  return { read, add(xs: string[]) { xs.forEach((x) => read().add(x)); try { localStorage.setItem(key, JSON.stringify([...known].slice(-2000))); } catch { /* kept for this visit */ } } };
}

/** Species and leagues to sort for as they are, under the cap. */
export const CAP_KEY = 'ivsieve-under-cap-ok', underCap = answered(CAP_KEY);
/** Search words, types and Pokédex numbers that none of the player's tags in the game is named (see tagNamesHtml): over 1,000 of them. */
export const TAGS_KEY = 'ivsieve-tag-names-ok', tagNames = answered(TAGS_KEY);
/** Extra search terms meant as typed: to select only what they find, or with their "or" (see looseOr). */
export const ONLY_KEY = 'ivsieve-only-ok', onlyThese = answered(ONLY_KEY);
