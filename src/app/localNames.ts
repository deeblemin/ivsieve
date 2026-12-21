// Species names in the player's game language: loaded on demand, one small file per language, with a search
// over them. Names are only shown and searched; the strings never use them.
import { PICKABLE, pickedForms, displayName, setNames, type Names, type SpeciesRow } from '../data';
import { setLocalSearch } from './plan';

const FILES = import.meta.glob<Names>('../data/names/names-*.json', { import: 'default' });

/**
 * A search key: compatibility forms folded (full-width letters), lower case, hiragana as katakana, and accents
 * dropped from Latin letters only (Hangul and other scripts are left whole).
 */
export function fold(x: string): string {
  return x.normalize('NFKC').toLowerCase()
    .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\u00c0-\u024f]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/[\s'’.·()\-‐]+/g, ' ').trim();
}

let loaded = '';

/** Use this game language's names (English, or a language without a names file, clears them). Resolves once set. */
export async function loadNames(lang: string): Promise<void> {
  if (lang === loaded) return;
  const file = FILES[`../data/names/names-${lang}.json`];
  const names = file ? await file() : null;
  loaded = lang;
  setNames(names);
  if (!names) { setLocalSearch(null); return; }
  // Every picked entry under its shown name, and under each of its forms' names.
  const index: { s: SpeciesRow; n: string }[] = [];
  for (const s of PICKABLE) {
    const all = new Set([displayName(s), ...pickedForms(s).map(displayName)]);
    for (const name of all) if (name !== s.name) index.push({ s, n: fold(name) });
  }
  const exact = new Map(index.map((e) => [e.n, e.s] as const));
  setLocalSearch({
    find: (typed) => exact.get(fold(typed)),
    search: (typed) => {
      const q = fold(typed);
      if (!q) return [];
      const out: { s: SpeciesRow; score: number }[] = [];
      for (const e of index) {
        const score = e.n === q ? 0 : e.n.startsWith(q) ? 1 : e.n.split(' ').some((w) => w.startsWith(q)) ? 2 : e.n.includes(q) ? 3 : -1;
        if (score >= 0) out.push({ s: e.s, score });
      }
      return out;
    },
  });
}
