/**
 * A model of the Pokemon GO search bar, covering the terms this tool emits.
 * Rules: "!" applies to one term; "," ":" ";" are OR and bind tighter than "&" "|" (AND).
 */
import { digit, stars } from './appraisal';
import type { IV } from './types';

export interface Mon {
  dex: number;
  family: number[];       // dex numbers in the same family
  iv: IV;
  cp: number;
  hp: number;
  flags: Set<string>;     // e.g. "shiny", "lucky", "shadow"
  tags: Set<string>;
  ageDays: number;
  region: string;         // regional variant or native region, e.g. "galar"
}

const FLAGS = new Set([
  'shiny', 'lucky', 'favorite', 'shadow', 'purified', 'costume', 'legendary', 'mythical', 'xxs', 'xs', 'xl', 'xxl',
  'background', 'locationbackground', 'specialbackground', 'hypertraining', 'gigantamax', 'dynamax', 'traded', 'hatched', '@special',
]);

const REGIONS = new Set(['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea']);

type Pred = (m: Mon) => boolean;

function numRange(spec: string): [number, number] {
  const m = /^(\d*)(-?)(\d*)$/.exec(spec);
  if (!m || (m[1] === '' && m[3] === '')) throw new Error(`bad range: ${spec}`);
  const lo = m[1] === '' ? -Infinity : +m[1];
  const hi = m[2] === '-' ? (m[3] === '' ? Infinity : +m[3]) : lo;
  return [lo, hi];
}

function term(t: string): Pred {
  if (t.startsWith('!')) {
    // Device test (Dec 2026): "!" does not work on appraisal terms ("!0attack", "!0-2attack"), so treat them as unsupported.
    if (/^!\d(-\d)?(attack|defense|hp)$/.test(t)) throw new Error(`unsupported in game: ${t}`);
    const p = term(t.slice(1)); return (m) => !p(m);
  }
  let x: RegExpExecArray | null;
  if ((x = /^(\d)(?:-(\d))?(attack|defense|hp)$/.exec(t))) {
    const lo = +x[1], hi = x[2] ? +x[2] : lo, i = ['attack', 'defense', 'hp'].indexOf(x[3]);
    return (m) => { const d = digit(m.iv[i]); return d >= lo && d <= hi; };
  }
  if (/^\d-\d\*$/.test(t)) throw new Error(`unsupported in game: ${t}`); // star ranges fail on device; use "3*,4*"
  if ((x = /^(\d)\*$/.exec(t))) {
    const lo = +x[1], hi = lo;
    return (m) => { const s = stars(m.iv); return s >= lo && s <= hi; };
  }
  if ((x = /^cp([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return (m) => m.cp >= lo && m.cp <= hi; }
  if ((x = /^hp([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return (m) => m.hp >= lo && m.hp <= hi; }
  // age ranges such as "age0-6" confirmed on device (Dec 2026)
  if ((x = /^age([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return (m) => m.ageDays >= lo && m.ageDays <= hi; }
  if ((x = /^\+(\d+)$/.exec(t))) { const d = +x[1]; return (m) => m.family.includes(d); }
  if (/^[\d-]+$/.test(t)) { const [lo, hi] = numRange(t); return (m) => m.dex >= lo && m.dex <= hi; }
  if (t === '#') return (m) => m.tags.size > 0;
  if (t.startsWith('#')) { const tag = t.slice(1); return (m) => m.tags.has(tag); }
  // "background" matches a location background or a special background (Bulbapedia, Background (GO)).
  if (t === 'background') return (m) => m.flags.has('background') || m.flags.has('locationbackground') || m.flags.has('specialbackground');
  if (FLAGS.has(t)) return (m) => m.flags.has(t);
  if (REGIONS.has(t)) return (m) => m.region === t;
  throw new Error(`term not modelled: ${t}`);
}

/**
 * Compile a search string into a predicate. AND-groups listed in `assumeTrue` are treated as
 * matching everything: used for extra terms the user typed, which can only narrow a search,
 * so assuming they match is the cautious choice when checking that no keeper is selected.
 */
export function compile(query: string, assumeTrue: readonly string[] = []): Pred {
  const skip = new Set(assumeTrue.map((g) => g.trim().toLowerCase()));
  const groups = query.toLowerCase().split(/[&|]/).map((g) => g.trim()).filter((g) => g && !skip.has(g))
    .map((g) => g.split(/[,:;]/).map((t) => t.trim()).filter(Boolean).map(term));
  return (m) => groups.every((g) => g.some((p) => p(m)));
}
