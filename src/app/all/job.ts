/* The background work for a setup for all species, in three kinds of steps: the keepers of some species, the strings, and the keeper
   check. The page shares the first and the last among its workers (see solve.ts). Knows nothing of settings or rankings. */
import { dexInfo } from '../../data';
import { ALL_IVS, ivSet } from '../../engine/stats';
import { digit, starKept, stars as starsOf } from '../../engine/appraisal';
import { keepers, topKeeperSet, type RankBy } from '../../engine/keepers';
import { ManyBuilder, group, leftIn, regroup, sorted, type ManyOptions, type Need, type Paste, type Sorted } from '../../engine/many';
import { keeperCheck, type DexInfo } from '../../engine/verify';
import type { BaseStats, KeeperSpec } from '../../engine/types';

/** One rule: the best n under a cap, or every IV within limits. */
export type Spread = { cap: number | null; level: number; buddy: boolean; n: number; by: RankBy; minCp: number; minAtk: number } | { spec: KeeperSpec };
/** A species, in each of the stats it comes in, and its rules. */
export interface Asked { bases: BaseStats[]; spreads: Spread[] }

export interface Build { needs: Need[]; count: number; options: ManyOptions; /** Numbers whose paste is settled, from an earlier build: only the others are dealt out. */ from?: [dex: number, paste: number][] }
export interface Built { pastes: Paste[]; /** Share of what these numbers' catches the pastes leave, estimated. */ left: number; groups: [number, number][]; /** Numbers no paste has room for. */ out: number[] }
export interface Check { texts: string[]; /** The numbers sorted, with what stays of each; and those that must never be selected at all. */ needs: Pick<Need, 'dex' | 'keep' | 'stars'>[]; never: number[] }

export type AllTask = { kind: 'keep'; asked: Asked[] } | ({ kind: 'many' } & Build) | ({ kind: 'sure' } & Check);
export interface AllResult { kept?: Uint8Array[]; built?: Built; wrong?: string[] }

export function runAll(t: AllTask): AllResult {
  if (t.kind === 'keep') return { kept: t.asked.map(keptBy) };
  return t.kind === 'many' ? { built: build(t) } : { wrong: selectsKept(t) };
}

/** 1 at each IV some rule keeps, in any of the stats. */
export function keptBy({ bases, spreads }: Asked): Uint8Array {
  const out = new Uint8Array(ALL_IVS.length);
  for (const b of bases) for (const s of spreads) {
    const one = 'spec' in s ? ivSet(keepers(b, s.spec)) : topKeeperSet(b, s.cap, s.level, s.buddy, s.n, s.by, s.minCp, s.minAtk);
    for (let i = 0; i < out.length; i++) if (one[i]) out[i] = 1;
  }
  return out;
}

/** Times the numbers are dealt out again, each to the paste it loses least in. More gain next to nothing. */
const ROUNDS = 3;
/** What a species may lose more, as a share of its catches, to have everything in one paste. */
const NO_WORSE = 0.002;
let last: { options: string; builder: ManyBuilder } | null = null;
export function build({ needs, count, options, from }: Build): Built {
  const key = JSON.stringify(options);
  if (last?.options !== key) last = { options: key, builder: new ManyBuilder(options) };
  const { builder } = last;
  const all = needs.map(sorted), out: number[] = [];
  /** The pastes for these species: more than one where they don't fit. A species too long for a paste of its own is left out of the strings. */
  type Filled = Paste & { shared: Uint8Array; price: number; has: Sorted[] };
  const fill = (species: Sorted[]): Filled[] => {
    if (!species.length) return [];
    const p = builder.paste(species);
    if (p) return [{ ...p, has: species }];
    if (species.length === 1) { out.push(species[0].need.dex); return []; }
    let of = group(species, 2);
    const least = of.filter((k) => k).length / of.length; // one that keeps far more than the rest would be split off alone, again and again
    if (Math.min(least, 1 - least) < 0.2) of = species.map((_, i) => (i * 2 < species.length ? 0 : 1));
    return [0, 1].flatMap((k) => fill(species.filter((_, i) => of[i] === k)));
  };
  const cost = (ps: Filled[]) => ps.reduce((v, p) => v + leftIn(p.has, p.shared), 0);
  const known = new Map(from);
  if (known.size) {
    // Those settled before stay where they are; each other one goes where it loses least.
    const settled = all.filter((s) => known.has(s.need.dex)), others = all.filter((s) => !known.has(s.need.dex));
    const kinds = [...new Set(settled.map((s) => known.get(s.need.dex)!))].sort((a, b) => a - b);
    const has = kinds.map((k) => settled.filter((s) => known.get(s.need.dex) === k)), now = has.map((x) => builder.paste(x)), home = regroup(others, now.map((p) => p ?? FULL));
    return finish(has.flatMap((x, k) => fill([...x, ...others.filter((_, i) => home[i] === k)].sort((a, b) => a.need.dex - b.need.dex))));
  }
  let of = group(all, Math.max(1, Math.min(count, all.length)));
  let best: Filled[] = [], least = Infinity;
  for (let round = 0; round < ROUNDS; round++) {
    out.length = 0;
    const kinds = [...new Set(of)].sort((a, b) => a - b), now = kinds.flatMap((k) => fill(all.filter((_, i) => of[i] === k)));
    const v = cost(now) + out.length;
    if (v >= least - 1e-9 || (best.length && now.length > best.length)) break;
    best = now; least = v;
    if (!now.length) break;
    of = regroup(all, now);
  }
  // Where little is kept, or much the same (no PvP at all), one paste may do as well as several.
  const single = best.length > 1 ? builder.paste(all) : null, alone: Filled[] = single ? [{ ...single, has: all }] : [];
  return finish(single && !out.length && cost(alone) <= least + all.length * NO_WORSE ? alone : best);

  function finish(pastes: Filled[]): Built {
    // Settings that keep everything leave nothing to transfer, and so no paste.
    if (!out.length && pastes.every((p) => p.has.every((s) => { const stays = p.shared.slice(); for (const c of s.may) stays[c] = 1; return stays.every(Boolean); }))) return { pastes: [], out: [], left: 1, groups: [] };
    const has = new Set(pastes.flatMap((p) => p.dexes)), total = all.reduce((v, s) => v + s.need.weight, 0);
    pastes.sort((a, b) => a.dexes[0] - b.dexes[0]);
    return {
      pastes: pastes.map(({ dexes, text, length }) => ({ dexes, text, length })), out: needs.filter((x) => !has.has(x.dex)).map((x) => x.dex),
      left: total ? cost(pastes) / total : 0, groups: pastes.flatMap((p, k) => p.dexes.map((d): [number, number] => [d, k])),
    };
  }
}
/** A paste that has no room for what it had already: it takes nothing more. */
const FULL = { shared: new Uint8Array(4096).fill(1), price: 0 };
const infos = new Map<number, DexInfo>();
const infoOf = (dex: number) => { let v = infos.get(dex); if (!v) infos.set(dex, v = dexInfo(dex)); return v; };
/**
 * The keeper check (engine/verify.ts), which reads the finished strings: every IV that must stay, of every number, in every form, against
 * every string. For a number the strings don't sort, that is every IV there is. What it finds: [] when safe.
 */
export function selectsKept({ texts, needs, never }: Check): string[] {
  const entries = [
    ...needs.map((x) => ({ label: `#${x.dex}`, scope: [x.dex], keepers: ALL_IVS.filter((iv, i) => x.keep[i] || starKept(x.stars, digit(iv[0]), starsOf(iv))) })),
    ...never.map((d) => ({ label: `#${d}, which no string is for`, scope: [d], keepers: [...ALL_IVS] })),
  ];
  return keeperCheck(entries, texts.map((text) => ({ text, note: '' })), infoOf).failures;
}
