/* Turns a setup for all species into strings: what each number keeps, the pastes, and the keeper check, shared among the background
   workers, or done on the page where the browser has none. */
import { SPECIES } from '../../data';
import type { Rankings } from '../../data/rankings';
import type { ManyOptions, Need } from '../../engine/many';
import { dexTerms } from '../../engine/forms';
import type { Piece } from '../../engine/piece';
import { translateOwn, translateWith } from '../translate';
import type { AllResult, AllTask, Built } from './job';
import { alwaysXxl, asked, collected, isFirst, megaForms } from './keep';
import { asksOf, type AllState, type Want } from './wants';

/** Does these steps and gives their results in the same order: side by side where there are workers. */
export type Run = (tasks: AllTask[]) => Promise<AllResult[]>;

export interface AllOutcome {
  pieces: (Piece & { dexes: number[] })[];
  /** Numbers left out of the strings: what they keep is too much to write in a paste of this length. */
  out: number[];
  /** What the strings keep of each number they sort. */
  needs: Need[];
  /** Keepers a string would select, by the keeper check: none, or nothing is shown. */
  wrong: string[];
}
/** What the strings end with, and how long they may be. */
export interface Terms { guards: string[]; own: string[]; extraTerms: string[]; maxLen: number; words: Readonly<Record<string, string>> }

/** Share of catches an evolved species makes up beside one found in the wild. A guess, and it only decides what gets the room in a paste. */
const EVOLVED = 0.3;
/** Pastes of 5,000 characters that leave few enough to check by hand: more hardly lower it. */
const USUAL = 6, FEWER = 3, LENGTH = 5000;
/** Exceptions keep IVs that others don't, which takes room: a paste more for so many, up to so many more. */
const PER_EXCEPTIONS = 100, MOST_MORE = 4;
export const pasteCount = (st: Pick<AllState, 'all' | 'targets'>, maxLen: number): number =>
  Math.max(1, Math.ceil(((st.all.pastes === 'fewer' ? FEWER : USUAL) + Math.min(MOST_MORE, Math.floor(st.targets.length / PER_EXCEPTIONS))) * LENGTH / maxLen));

const kept = new Map<string, Uint8Array>();
/** What each number a setup sorts keeps. */
export async function needsOf(st: AllState, data: Rankings, run: Run): Promise<Need[]> {
  const { wants, dexes, stars } = asksOf(st, data);
  const jobs = wants.map((w) => { const a = asked(w.id, w.rules); return { a, key: JSON.stringify(a) }; });
  if (kept.size > 8000) kept.clear();
  const missing = [...new Map(jobs.filter((j) => !kept.has(j.key)).map((j) => [j.key, j.a])).entries()], SHARE = 60;
  const tasks: AllTask[] = [], keys: string[][] = [];
  for (let i = 0; i < missing.length; i += SHARE) { const part = missing.slice(i, i + SHARE); tasks.push({ kind: 'keep', asked: part.map(([, a]) => a) }); keys.push(part.map(([k]) => k)); }
  (await run(tasks)).forEach((r, i) => r.kept!.forEach((k, j) => kept.set(keys[i][j], k)));
  const needs = new Map(dexes.map((dex): [number, Need] => {
    const keep = new Uint8Array(4096);
    for (const i of collected(dex, st)) keep[i] = 1;
    return [dex, { dex, keep, stars: stars.get(dex), mega: megaForms(dex), weight: isFirst(dex) ? 1 : EVOLVED }];
  }));
  wants.forEach((w, i) => {
    const one = kept.get(jobs[i].key)!;
    for (const d of w.dexes) { const n = needs.get(d); if (n) for (let k = 0; k < 4096; k++) if (one[k]) n.keep[k] = 1; }
  });
  return [...needs.values()];
}

function alike(a: Need, b: Need): boolean {
  if (a.stars !== b.stars) return false;
  for (let i = 0; i < 4096; i++) if (a.keep[i] !== b.keep[i]) return false;
  return true;
}
/** How the numbers are dealt out without the exceptions, so that one changes only the paste its species is in. */
let grouping: { key: string; groups: Built['groups'] } | null = null;

export async function solveAll(st: AllState, data: Rankings, t: Terms, run: Run): Promise<AllOutcome> {
  const needs = await needsOf(st, data, run);
  const size = (text: string) => translateWith(text, t.words).length;
  const protect = t.guards.filter((g) => g !== 'mega0'), xxl = needs.map((x) => x.dex).filter(alwaysXxl);
  /** What a paste with these numbers ends with. "!xxl" lets through what is always that size: the other sizes of its number never are. */
  const ending = (dexes: readonly number[]) => [...t.extraTerms, ...protect.map((g) => (g === '!xxl' ? [g, ...dexTerms(xxl.filter((d) => dexes.includes(d)))].join() : g))].join('&');
  const tail = ending(xxl);
  const megaTerm = !t.guards.includes('mega0') ? '' : protect.includes('!shadow') ? 'mega0' : 'mega0,shadow';
  const options: ManyOptions = {
    room: t.maxLen - (tail ? size(tail) + 1 : 0) - (t.own.length ? translateOwn(t.own.join('&'), t.words).length + 1 : 0), megaTerm,
    words: { attack: t.words.attack.length, defense: t.words.defense.length, hp: t.words.hp.length, mega: megaTerm ? size(megaTerm) : 0,
      forms: Object.fromEntries([...new Set(needs.flatMap((x) => (x.mega ?? []).flat()))].map((w) => [w, size(w)])) },
  };
  const count = pasteCount(st, t.maxLen);
  let from: Built['groups'] | undefined;
  if (st.targets.length) {
    const plain: AllState = { ...st, targets: [] }, key = JSON.stringify([plain, options, count]), general = await needsOf(plain, data, run);
    if (grouping?.key !== key) grouping = { key, groups: (await run([{ kind: 'many', needs: general, count, options }]))[0].built!.groups };
    const was = new Map(general.map((x) => [x.dex, x])), same = new Set(needs.filter((x) => { const y = was.get(x.dex); return y && alike(x, y); }).map((x) => x.dex));
    from = grouping.groups.filter(([d]) => same.has(d));
  }
  const { pastes, out } = (await run([{ kind: 'many', needs, count, options, from }]))[0].built!;
  const pieces = pastes.map(({ dexes, text }) => {
    const end = ending(dexes), core = end ? `${text}&${end}` : text;
    return { dexes, core, text: [core, ...t.own].join('&'), note: '' };
  });
  // Every string against every number: those it must take nothing of at all are the ones no paste is for.
  const sorts = new Set(pastes.flatMap((p) => p.dexes)), never = [...new Set(SPECIES.map((s) => s.dex))].filter((d) => !sorts.has(d));
  const texts = pieces.map((p) => p.core), checked = needs.filter((x) => sorts.has(x.dex)), checks: AllTask[] = [], PARTS = 8;
  for (let i = 0; i < PARTS; i++) checks.push({ kind: 'sure', texts, needs: checked.filter((_, k) => k % PARTS === i), never: never.filter((_, k) => k % PARTS === i) });
  const wrong = (await run(checks)).flatMap((r) => r.wrong ?? ['the check gave no answer']);
  return { pieces, out, needs: checked, wrong };
}
/** What a species keeps by some rules, as worked out for the strings on screen. */
export const keptFor = (w: Want): Uint8Array | undefined => kept.get(JSON.stringify(asked(w.id, w.rules)));
