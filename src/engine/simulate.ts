/**
 * A model of the Pokemon GO search bar, covering the terms this tool emits.
 * Rules: "!" applies to one term; "," ":" ";" are OR and bind tighter than "&" "|" (AND).
 */
import { digit, stars } from './appraisal';
import { TYPES, TYPE_WORDS } from './forms';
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
  gender?: string;        // "male" or "female" where the checks tell them apart
  types?: readonly string[]; // the types that tell its forms apart ("steel", "ghost", "flying"), where the checks need them
  mega?: number[];        // Mega Level of each of its Megas, 0 (never done) to 4; left out for Pokemon that can't Mega Evolve (no Mega, another regional form, Shadow)
  level?: number;         // the level its CP shows; left out where the search must not be trusted to know it (the keeper check)
  secondAttack?: string;  // the type of its second charged attack; left out when it has none
  buddy?: number;         // buddy level, 0 (never a buddy) to 5 (best buddies); 0 when left out
}

const FLAGS = new Set([
  'shiny', 'lucky', 'favorite', 'shadow', 'purified', 'costume', 'legendary', 'mythical', 'xxs', 'xs', 'xl', 'xxl',
  'background', 'specialbackground', 'locationbackground', 'hypertraining', 'gigantamax', 'dynamax', 'traded', 'hatched', '@special', 'adventureeffect',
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

/**
 * What a term reads: 'iv' the IVs (appraisal, stars), 'stat' the CP or HP (which change with level),
 * 'fixed' everything else (species, family, flags, tags, age, region).
 */
type Kind = 'fixed' | 'iv' | 'stat';
const kinds = new WeakMap<Pred, Kind>();
/** The terms that read nothing but the Pokédex number. */
const ofNumber = new WeakSet<Pred>();
const kind = (p: Pred, k: Kind) => (kinds.set(p, k), p);

function term(t: string): Pred {
  if (t.startsWith('!')) {
    // Device test (Dec 2026): "!" does not work on appraisal terms ("!0attack", "!0-2attack"), so treat them as unsupported.
    if (/^!\d(-\d)?(attack|defense|hp)$/.test(t)) throw new Error(`unsupported in game: ${t}`);
    // Device test (Dec 2026): "!" is ignored on Mega Levels ("!mega1" finds the same as "mega1"), so never write it.
    if (/^!mega/.test(t)) throw new Error(`unsupported in game: ${t}`);
    const p = term(t.slice(1)), not = kind((m) => !p(m), kinds.get(p)!);
    if (ofNumber.has(p)) ofNumber.add(not);
    return not;
  }
  let x: RegExpExecArray | null;
  if ((x = /^(\d)(?:-(\d))?(attack|defense|hp)$/.exec(t))) {
    const lo = +x[1], hi = x[2] ? +x[2] : lo, i = ['attack', 'defense', 'hp'].indexOf(x[3]);
    return kind((m) => { const d = digit(m.iv[i]); return d >= lo && d <= hi; }, 'iv');
  }
  if (/^\d-\d\*$/.test(t)) throw new Error(`unsupported in game: ${t}`); // star ranges fail on device; use "3*,4*"
  if ((x = /^(\d)\*$/.exec(t))) {
    const lo = +x[1], hi = lo;
    return kind((m) => { const s = stars(m.iv); return s >= lo && s <= hi; }, 'iv');
  }
  if ((x = /^cp([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return kind((m) => m.cp >= lo && m.cp <= hi, 'stat'); }
  if ((x = /^hp([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return kind((m) => m.hp >= lo && m.hp <= hi, 'stat'); }
  // age ranges such as "age0-6" confirmed on device (Dec 2026)
  if ((x = /^age([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return kind((m) => m.ageDays >= lo && m.ageDays <= hi, 'fixed'); }
  // buddy0 (never a buddy) to buddy5 (best buddies), per Pokémon GO's help on searching (Dec 2026)
  if ((x = /^buddy([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return kind((m) => (m.buddy ?? 0) >= lo && (m.buddy ?? 0) <= hi, 'fixed'); }
  // candyxl: powered up or caught above level 40, not counting a current best buddy's extra level (device test,
  // Dec 2026: finds Mighty Pokemon caught above 40 and never powered up, not ones at exactly 40, and "!" works on it). So a level shown as 40.5
  // or 41 may still be found without it; only from 41.5 on is it certain. A Pokemon whose level isn't given counts as not found.
  if (t === 'candyxl') return kind((m) => (m.level ?? 0) > 41, 'fixed');
  // mega0: has a Mega it has never done. It leaves out Pokemon that can't Mega Evolve, Shadow ones too, but still finds
  // a Mewtwo that has done only one of its two Megas (device tests, Dec 2026).
  if ((x = /^mega([\d-]+)$/.exec(t))) { const [lo, hi] = numRange(x[1]); return kind((m) => m.mega !== undefined && !m.flags.has('shadow') && m.mega.some((l) => l >= lo && l <= hi), 'fixed'); }
  if ((x = /^\+(\d+)$/.exec(t))) { const d = +x[1]; return kind((m) => m.family.includes(d), 'fixed'); }
  if (/^[\d-]+$/.test(t)) { const [lo, hi] = numRange(t), p = kind((m) => m.dex >= lo && m.dex <= hi, 'fixed'); ofNumber.add(p); return p; }
  if (t === '#') return kind((m) => m.tags.size > 0, 'fixed');
  if (t.startsWith('#')) { const tag = t.slice(1); return kind((m) => m.tags.has(tag), 'fixed'); }
  // @3move: has no second charged attack; with "!", has one (device test, Dec 2026). Strings are built with it, and written
  // for the game with the types an attack there can have, "!@3fire" and so on (app/translate.ts).
  if (t === '@3move') return kind((m) => m.secondAttack === undefined, 'fixed');
  if ((x = /^@3([a-z]+)$/.exec(t))) { const type = x[1]; if (TYPES.includes(type)) return kind((m) => m.secondAttack === type, 'fixed'); }
  if (FLAGS.has(t)) return kind((m) => m.flags.has(t), 'fixed');
  if (REGIONS.has(t)) return kind((m) => m.region === t, 'fixed');
  // gender words confirmed on device (Dec 2026); a Pokemon whose gender isn't modelled matches neither
  if (t === 'male' || t === 'female') return kind((m) => m.gender === t, 'fixed');
  // types confirmed on device (Dec 2026); a Pokemon whose types aren't modelled matches none
  if ((TYPE_WORDS as readonly string[]).includes(t)) return kind((m) => !!m.types?.includes(t), 'fixed');
  throw new Error(`term not modelled: ${t}`); // a blank one too, as in "!66,". In the game "183&!183," finds nothing (tried 2027-01-01), but that is all we know of blanks
}

/** Compile a search string into a predicate. Throws on a term the model doesn't know. */
export function compile(query: string): Pred {
  const groups = parse(query), open = new Map<number, Pred[][]>();
  return (m) => {
    // What the numbers in it say is the same for every Pokemon of a number, so it is asked once for each: a paste can name hundreds.
    let left = open.get(m.dex);
    if (!left) open.set(m.dex, left = groups.filter((g) => !g.some((p) => ofNumber.has(p) && p(m))).map((g) => g.filter((p) => !ofNumber.has(p))));
    return left.every((g) => g.some((p) => p(m)));
  };
}

function parse(query: string): Pred[][] {
  return query.toLowerCase().split(/[&|]/).map((g) => g.trim()).filter(Boolean)
    .map((g) => g.split(/[,:;]/).map((t) => t.trim()).map(term));
}

/** Whether what this search finds follows from IVs, CP and HP alone. False for terms the model doesn't know. */
export function byStatsAlone(query: string): boolean {
  try { return parse(query).every((g) => g.every((p) => kinds.get(p) !== 'fixed')); } catch { return false; }
}

/** A search, worked out ahead for one kind of Pokemon: per IV, true, false, or a test of CP and HP. */
export type Staged = (iv: IV) => boolean | ((cp: number, hp: number) => boolean);

/**
 * The same answers as compile(query)(m), for Pokemon that differ from `base` only in IVs, CP and HP,
 * with the work split by what each term reads: species and flag terms once, IV terms once per IV,
 * and only CP and HP terms per level. Used for the leftover estimate, which asks about every IV at 8 levels.
 * Null when the search finds none of this kind, whatever their IVs, CP and HP.
 */
export function stage(query: string, base: Mon): Staged | null {
  const groups: { iv: Pred[]; stat: Pred[] }[] = [];
  for (const g of parse(query)) {
    if (g.some((p) => !kinds.has(p))) throw new Error('term without a kind'); // cannot happen: every term() branch sets one
    if (g.some((p) => kinds.get(p) === 'fixed' && p(base))) continue; // always true for this kind of Pokemon
    const iv = g.filter((p) => kinds.get(p) === 'iv'), stat = g.filter((p) => kinds.get(p) === 'stat');
    if (!iv.length && !stat.length) return null;
    groups.push({ iv, stat });
  }
  return (iv) => {
    const m: Mon = { ...base, iv };
    const open = groups.filter((g) => !g.iv.some((p) => p(m)));
    if (!open.length) return true;
    if (open.some((g) => !g.stat.length)) return false;
    return (cp, hp) => { m.cp = cp; m.hp = hp; return open.every((g) => g.stat.some((p) => p(m))); };
  };
}
