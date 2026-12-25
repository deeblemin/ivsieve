// Species names in the player's game language: loaded on demand, one small file per language, with a search
// over them. Names are only shown and searched; the strings never use them.
import { PICKABLE, pickedForms, displayName, setNames, type Names, type SpeciesRow } from '../data';
import { LANGUAGES } from './i18n';
import { setLocalSearch, setShadowWord } from './plan';

const FILES = new Map(Object.entries(import.meta.glob<Names>('../data/names/names-*.json', { import: 'default' })));

/**
 * A search key: compatibility forms folded (full-width letters), lower case, hiragana as katakana, and accents
 * dropped from Latin letters only (Hangul and other scripts are left whole).
 */
export function fold(x: string): string {
  return x.normalize('NFKC').toLowerCase()
    .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\u00c0-\u024f]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/[\s'’.·・()\-‐]+/g, ' ').trim();
}

/** Without spaces: カプコケコ for カプ・コケコ, "slowbrogalar". */
const tight = (x: string) => x.replace(/ /g, '');
/** A regional form as players say it, from "Slowbro (Forma de Galar)" or "ヤドラン (ガラルのすがた)": "Slowbro de Galar", "ガラルヤドラン", "गलार स्लोब्रो". */
export function regionFirst(name: string): string | null {
  const m = /^(.+) \((?:(?:Form[ae] (?=d)|ร่าง)(.+)|(.+?)(?:のすがた|의 모습|的樣子|-Form|ская Форма| (?:\u095e|\u092b\u093c)ॉर्म))\)$/u.exec(name);
  return !m ? null : m[2] ? `${m[1]} ${m[2]}` : `${m[3]} ${m[1]}`;
}

/**
 * A Mega the game's text has no name for yet is named the way that language names the others: "Mega-Dragoran" as
 * "Mega-Bisaflor", with the game's own name used as soon as it has one. Learned from the names it has, so no language or
 * Mega is listed here. Without enough to go by, a Mega stays in English.
 */
export function withMegas(names: Names): Names {
  const megas = PICKABLE.flatMap((s) => { const kind = /_mega(_[a-z])?$/.exec(s.id)?.[0]; return s.mega && kind && names.b[s.dex] ? [{ s, kind, base: names.b[s.dex] }] : []; });
  const ways = new Map<string, Map<string, number>>();
  for (const { s, kind, base } of megas) {
    const [before, after, more] = (names.w[s.id] ?? '').split(base);
    if (after === undefined || more !== undefined) continue;
    const of = ways.get(kind) ?? new Map<string, number>(), way = JSON.stringify([before, after]);
    ways.set(kind, of.set(way, (of.get(way) ?? 0) + 1));
  }
  const w = { ...names.w };
  for (const { s, kind, base } of megas) {
    const best = [...(ways.get(kind) ?? [])].sort((a, b) => b[1] - a[1])[0];
    if (!w[s.id] && best) { const [before, after] = JSON.parse(best[0]) as string[]; w[s.id] = before + base + after; }
  }
  return { ...names, w };
}

let loaded = '';

/** Use this game language's names (English, or a language without a names file, clears them). Resolves once set. */
export async function loadNames(lang: string): Promise<void> {
  if (lang === loaded) return;
  const file = FILES.get(`../data/names/names-${lang}.json`);
  const names = typeof file === 'function' ? await file() : null; // English and unknown languages have none
  loaded = lang;
  setNames(names && withMegas(names));
  setShadowWord(LANGUAGES[lang]?.terms.shadow);
  if (!names) { setLocalSearch(null); return; }
  // Every picked entry under its shown name, and under each of its forms' names.
  const index: { s: SpeciesRow; n: string; tight: string }[] = [];
  for (const s of PICKABLE) {
    const all = new Set([displayName(s), ...pickedForms(s).map(displayName)]);
    for (const name of all) if (name !== s.name) {
      const n = fold(name);
      index.push({ s, n, tight: tight(n) });
      const other = regionFirst(name);
      if (other) index.push({ s, n: fold(other), tight: tight(fold(other)) });
    }
  }
  const exact = new Map(index.flatMap((e) => [[e.tight, e.s], [e.n, e.s]] as const));
  setLocalSearch({
    find: (typed) => exact.get(fold(typed)) ?? exact.get(tight(fold(typed))),
    search: (typed) => {
      const q = fold(typed), qt = tight(q);
      if (!q) return [];
      const out: { s: SpeciesRow; score: number }[] = [];
      for (const e of index) {
        const score = e.n === q ? 0 : e.n.startsWith(q) ? 1 : e.n.split(' ').some((w) => w.startsWith(q)) ? 2 : e.n.includes(q) ? 3 : e.tight.startsWith(qt) ? 3 : -1;
        if (score >= 0) out.push({ s: e.s, score });
      }
      return out;
    },
  });
}
