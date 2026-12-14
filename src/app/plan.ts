import { bestStats, keepers, topKeepers, functionalHundos, ALL_IVS, HUNDO, NUNDO, type Entry, type IV, type KeeperSpec, type Bound } from '../engine';
import { SPECIES, familyDex, formTerms, inseparableForms, type SpeciesRow } from '../data';
import { CAPS, GUARD_LABELS, SHORT, type Rule, type State } from './state';

export const byId = new Map(SPECIES.map((s) => [s.id, s]));
export const byName = new Map(SPECIES.map((s) => [s.name.toLowerCase(), s]));

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const bound = (min: string, max: string): Bound | undefined => {
  const b: Bound = { min: num(min), max: num(max) };
  return b.min === undefined && b.max === undefined ? undefined : b;
};
export function specOf(r: Rule): KeeperSpec {
  return { cap: CAPS[r.league], maxLevel: r.maxLevel, bestBuddy: r.bestBuddy, atk: bound(r.atkMin, r.atkMax), def: bound(r.defMin, r.defMax), hp: bound(r.hpMin, r.hpMax), product: bound(r.productMin, ''), cp: bound(r.cpMin, '') };
}

export function ruleKeepers(s: SpeciesRow, r: Rule): IV[] {
  if (r.mode === 'top') return topKeepers(s.base, CAPS[r.league], r.maxLevel, r.bestBuddy, Math.max(0, Math.floor(Number(r.topN) || 0)), r.rankBy, Number(r.cpMin) || 0);
  return keepers(s.base, specOf(r));
}

export function rangeHint(s: SpeciesRow, r: Rule): string {
  const st = ALL_IVS.map((iv) => bestStats(s.base, iv, CAPS[r.league], r.maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!st.length) return 'No IV combination fits under this cap.';
  const f = (k: 'atk' | 'def' | 'hp') => { const v = st.map((x) => x[k]); return `${Math.min(...v).toFixed(k === 'hp' ? 0 : 1)} to ${Math.max(...v).toFixed(k === 'hp' ? 0 : 1)}`; };
  return `Possible at level ${r.maxLevel}: Attack ${f('atk')}, Defense ${f('def')}, HP ${f('hp')}.`;
}

export interface TargetPlan {
  species: SpeciesRow;
  keepers: IV[];
  why: Map<string, string[]>;   // "a/d/s" -> reasons it is kept
}

/** Turn the user's choices into engine entries: one per chosen species, keepers = union of all its rules and collector keeps. */
export function plan(state: State): { entries: Entry[]; targets: (TargetPlan | null)[]; warnings: string[] } {
  const entries: Entry[] = [];
  const warnings: string[] = [];
  const targets = state.targets.map((t) => {
    const s = byId.get(t.species);
    if (!s) return null;
    const why = new Map<string, string[]>();
    const add = (ivs: IV[], tag: string) => ivs.forEach((iv) => { const k = iv.join('/'); why.set(k, [...(why.get(k) ?? []), tag]); });
    const others = inseparableForms(s);
    for (const r of t.rules) {
      const ks = ruleKeepers(s, r);
      // The search can't tell these forms apart, so also keep what would be a keeper for them under the same rule.
      for (const o of others) add(ruleKeepers(o, r), `${SHORT[r.league]} (${o.name})`);
      add(ks, `${SHORT[r.league]}${r.mode === 'top' ? ` top ${r.topN}` : ''}${Number(r.cpMin) > 0 ? `, CP ${r.cpMin}+` : ''}`);
      if (!ks.length) warnings.push(`${s.name}, ${SHORT[r.league]} League: no IV combination meets these requirements.`);
      if (ks.length === 4096) warnings.push(`${s.name}, ${SHORT[r.league]} League: every IV combination qualifies${r.mode === 'stats' ? ' (no stat limits are set yet)' : ''}, so nothing of this species can be transferred.`);
    }
    if (state.keepHundo) add([HUNDO], 'Hundo');
    if (state.keepFunctional) {
      const fh = [s, ...others].flatMap((f) => [...functionalHundos(f.base, 50), ...functionalHundos(f.base, 51)]);
      add([...new Map(fh.filter((iv) => iv[2] !== 15).map((iv) => [iv.join(','), iv])).values()], 'Functional hundo');
    }
    if (state.keepNundo) add([NUNDO], 'Nundo');
    const ks = [...why.keys()].map((k) => k.split('/').map(Number) as unknown as IV);
    const scope = t.family ? familyDex(s) : [s.dex];
    entries.push({ label: s.name, scope, formTerms: formTerms(s, scope), keepers: ks });
    if (others.length) warnings.push(`${s.name}: the game can't tell it apart from ${others.map((o) => o.name).join(', ')} by search, so IVs that would be keepers for those forms under the same rules are kept too.`);
    return { species: s, keepers: ks, why };
  });
  return { entries, targets, warnings };
}

export const guardTerms = GUARD_LABELS.map(([t]) => t);

export interface RuleReport { league: string; rank: number; of: number; cp: number; level: number }

/** Where one IV stands under each rule: its rank by the rule's measure at the best level (rank 0: it can't fit the cap). */
export function ivReport(s: SpeciesRow, rules: Rule[], iv: IV): RuleReport[] {
  return rules.map((r) => {
    const cap = CAPS[r.league];
    const levels = r.bestBuddy ? [r.maxLevel, r.maxLevel + 1] : [r.maxLevel];
    const by = r.mode === 'top' ? r.rankBy : 'product';
    let best: RuleReport | null = null;
    for (const L of levels) {
      const me = bestStats(s.base, iv, cap, L);
      if (!me) continue;
      const score = (b: NonNullable<typeof me>) => (by === 'bulk' ? b.def * b.hp : b.product);
      const mine = score(me);
      let rank = 1, of = 0;
      for (const o of ALL_IVS) { const b = bestStats(s.base, o, cap, L); if (!b) continue; of++; if (score(b) > mine + 1e-9) rank++; }
      if (!best || rank < best.rank) best = { league: SHORT[r.league], rank, of, cp: me.cp, level: me.level };
    }
    return best ?? { league: SHORT[r.league], rank: 0, of: 0, cp: 0, level: 0 };
  });
}
