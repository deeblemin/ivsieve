/* What a setup for all species keeps, put the way the background workers take it: stats and numbers only, so that they need neither
   the rankings nor the page's code. */
import { SPECIES, dexInfo, displayName, lineDex, pickedForms, sameStats, sameStatsName, storageForm, type SpeciesRow } from '../../data';
import { formsOf, tellApart } from '../../engine/forms';
import { megaCount } from '../../engine/levels';
import { ivIndex } from '../../engine/stats';
import { HUNDO, NUNDO, functionalHundos } from '../../engine/keepers';
import { byId, specOf } from '../plan';
import { CAPS, minCp, type Rule, type State } from '../state';
import type { Asked, Spread } from './job';

/** A species and the forms picked with it that have other stats: a search can't tell them apart, so what any would keep stays.
 * A Mega is in place of the form it is stored as, as in keepersOf in plan.ts: what is kept for Mega Medicham is the best for its stats, not Medicham's. */
export const formsOfPick = (s: SpeciesRow): SpeciesRow[] => [s, ...pickedForms(storageForm(s)).filter((f) => !sameStats(f, storageForm(s)))];
/** One of those forms by its own name, with the ones that share its stats: "Wormadam (Trash)", where the pick is called "Wormadam (Plant, Sandy & Trash)". */
export const formName = (f: SpeciesRow, s: SpeciesRow): string => (f.mega ? displayName(f) : sameStatsName(SPECIES.find((x) => x.id === f.id) ?? f, storageForm(s)));

const spread = (r: Rule): Spread => (r.mode === 'top'
  ? { cap: CAPS[r.league], level: r.maxLevel, buddy: r.bestBuddy, n: Math.max(0, Math.floor(Number(r.topN) || 0)), by: r.rankBy, minCp: minCp(r), minAtk: Number(r.topAtkMin) || 0 }
  : { spec: specOf(r) });
/** What to work out for a species kept by these rules, as ruleKeepers in plan.ts does for one. */
export function asked(id: string, rules: readonly Rule[]): Asked {
  const s = byId.get(id);
  return { bases: s ? formsOfPick(s).map((f) => f.base) : [], spreads: rules.map(spread) };
}

type Collect = Pick<State, 'keepHundo' | 'keepFunctional' | 'keepNundo'>;
/** What stays of a number whatever it is ranked for. A functional hundo counts for each species it can become. */
export function collected(dex: number, c: Collect): number[] {
  const out: number[] = [];
  if (c.keepHundo) out.push(ivIndex(HUNDO));
  if (c.keepNundo) out.push(ivIndex(NUNDO));
  if (c.keepFunctional) {
    let v = functional.get(dex);
    if (!v) functional.set(dex, v = becomes(dex).flatMap((s) => [50, 51].flatMap((L) => functionalHundos(s.base, L).filter((iv) => iv[2] !== 15).map(ivIndex))));
    out.push(...v);
  }
  return out;
}
const functional = new Map<number, number[]>(); // the same at every change, for hundreds of numbers
let later: Map<number, SpeciesRow[]> | undefined;
/** Every stored form that this number is, or can evolve into. */
export function becomes(dex: number): SpeciesRow[] {
  if (!later) { later = new Map(); for (const s of SPECIES) for (const d of lineDex(s)) later.set(d, [...(later.get(d) ?? []), s]); }
  return later.get(dex) ?? [];
}
/** For each term a number needs against Mega Evolved ones, the words that let its forms without a Mega through: "mega0" (never Mega Evolved)
 * finds only what can Mega Evolve, so it would hide every Alolan Raichu. None for a number without a Mega. */
export function megaForms(dex: number): string[][] {
  let v = megas.get(dex);
  if (!v) {
    const info = dexInfo(dex), forms = info.megas ? formsOf(info, false).map((form) => ({ dex, form })) : [];
    megas.set(dex, v = tellApart(forms.filter((c) => megaCount(info, c.form)), forms).map((x) => x.words));
  }
  return v;
}
const megas = new Map<number, string[][]>();
/** Found as it is in the wild, more or less: it evolves from nothing. */
export const isFirst = (dex: number) => !evolved.has(dex);
const evolved = new Set(SPECIES.filter((s) => s.from).map((s) => s.dex));
