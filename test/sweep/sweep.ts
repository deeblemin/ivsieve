/**
 * Builds strings for many setups and lists any that end with no strings: the safety check refused them, or the
 * builder gave up. Such a setup is never unsafe, but its user sees "this is a bug" instead of strings.
 * Run on each data refresh (npm run sweep), which opens an issue for anything listed here.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { run } from '../../src/app/worker';
import { plan } from '../../src/app/plan';
import { PICKABLE, SPECIES, inseparableForms, lineDex, sizesOf } from '../../src/data';
import { FRESH_LEVELS, GUARD_LABELS, ageTerm, clampLen, example, guardsFor, rule, type League, type State } from '../../src/app/state';

type Setup = { name: string; state: State };

function check(s: Setup): string | null {
  const { entries } = plan(s.state);
  if (!entries.length) return null;
  const st = s.state;
  const guards = guardsFor(st);
  const userTerms = guards.filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  const r = run({ id: 1, input: {
    entries, guards, userTerms, extraTerms: st.catchDays ? [ageTerm(st.catchDays)!] : [], maxLen: clampLen(st.maxLen),
    keeperLevels: st.catchDays && st.fresh ? FRESH_LEVELS : undefined, prefer: st.prefer,
  } });
  if (r.error) return `${s.name}: ${r.error}`;
  if (!r.outcome) return `${s.name}: no strings`;
  if (!r.outcome.check.ok) return `${s.name}: ${r.outcome.check.failures[0]}`;
  return null;
}

const one = (species: string, family: boolean, leagues: League[]) => ({ species, family, rules: leagues.map((l) => rule(l)) });

/** Every setup, in a fixed order, so shards split the work the same way each time. */
export function setups(): Setup[] {
  const out: Setup[] = [];
  for (const s of PICKABLE) for (const family of [true, false]) {
    out.push({ name: `${s.name}, earlier evolutions ${family ? 'on' : 'off'}`, state: { ...example(), targets: [one(s.id, family, ['great', 'ultra', 'master'])] } });
  }
  for (const s of PICKABLE) {
    out.push({ name: `${s.name}, Little and Great, 60 characters, caught this week, fresh, fewest left`,
      state: { ...example(), targets: [one(s.id, true, ['little', 'great'])], catchDays: 7, fresh: true, maxLen: 60, prefer: 'left' } as State });
  }
  // every two species whose scopes overlap: forms of one Pokedex number, a species and its earlier forms
  const scope = new Map(PICKABLE.map((s) => [s.id, lineDex(s)]));
  for (const a of PICKABLE) for (const b of PICKABLE) {
    if (a.id >= b.id || !scope.get(a.id)!.some((d) => scope.get(b.id)!.includes(d))) continue;
    for (const family of [true, false]) {
      out.push({ name: `${a.name} (Great) with ${b.name} (Ultra), earlier evolutions ${family ? 'on' : 'off'}`, state: { ...example(), targets: [one(a.id, family, ['great']), one(b.id, family, ['ultra'])] } });
    }
  }
  return out;
}

/** Check every n-th setup starting at `shard`; writes what failed to sweep-report/shard-<n>.txt and returns it. */
export function sweep(shard: number, of: number): string[] {
  const failed = setups().filter((_, i) => i % of === shard).map(check).filter((x): x is string => x !== null);
  mkdirSync('sweep-report', { recursive: true });
  writeFileSync(`sweep-report/shard-${shard}.txt`, failed.map((f) => `- ${f}\n`).join(''));
  return failed;
}

/**
 * Pokedex numbers whose forms differ in stats but that the search can't tell apart, as of Dec 2026. Their strings
 * keep anything that would be a keeper as any of the forms (safe, but the player may expect only the form picked).
 * A new one is worth a look: maybe the game's search can separate it, as it does genders and pumpkin sizes.
 */
export const KNOWN_INSEPARABLE = [150, 386, 413, 479, 483, 484, 487, 492, 641, 642, 645, 646, 718, 720, 745, 800, 888, 889, 905];

/** Things in the species data worth a person's look (none of them unsafe); writes them to sweep-report/review.txt. */
export function review(): string[] {
  const out: string[] = [];
  const name = (dex: number) => SPECIES.filter((s) => s.dex === dex).map((s) => s.name).join(', ');
  const now = [...new Set(SPECIES.filter((s) => inseparableForms(s).length).map((s) => s.dex))];
  for (const d of now) if (!KNOWN_INSEPARABLE.includes(d)) out.push(`#${d} (${name(d)}): new forms with different stats that the search can't tell apart. Each target keeps the others' keepers too; can the game's search separate them? If not, add ${d} to KNOWN_INSEPARABLE.`);
  for (const d of KNOWN_INSEPARABLE) if (!now.includes(d)) out.push(`#${d}: no longer has forms the search can't tell apart; remove it from KNOWN_INSEPARABLE.`);
  const sized = new Set(SPECIES.filter((s) => sizesOf(s)).map((s) => s.dex));
  for (const s of SPECIES) if (sized.has(s.dex) && !sizesOf(s)) out.push(`${s.name}: other forms of #${s.dex} come in set sizes, but the game data gives this one none, so it is judged with every size.`);
  mkdirSync('sweep-report', { recursive: true });
  writeFileSync('sweep-report/review.txt', out.map((f) => `- ${f}\n`).join(''));
  return out;
}
