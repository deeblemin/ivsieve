/**
 * Builds strings for many setups and lists two kinds of trouble. Run on each data refresh (npm run sweep):
 * - Missing: a setup that ends with no strings, because the safety check refused them or the builder gave up, or with strings that
 *   select nothing of a form. Never unsafe, but no use to the player. The refresh opens an issue for it.
 * - Unsafe: strings the site would show that select a keeper, or a Pokemon nobody asked to sort, by the rules of
 *   second-opinion.ts, which shares no code with the site. The refresh is held back.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { run } from '../../src/app/worker';
import { plan } from '../../src/app/plan';
import { PICKABLE, SPECIES, inseparableForms, lineDex, sizesOf } from '../../src/data';
import { translatePiece, wordsFor } from '../../src/app/i18n';
import { FRESH_LEVELS, ageTerm, clampLen, example, extraTerms, guardsFor, rule, type League, type State } from '../../src/app/state';
import { wronglySelected, type Card } from '../integration/second-opinion';

type Setup = { name: string; state: State };

interface Found { missing: string[]; unsafe: string[] }
const ENGLISH = wordsFor('english');

/** The same choices, as second-opinion.ts takes them: every spread here is a top list by stat product. */
const cardsOf = (st: State): Card[] => st.targets.map((t) => ({ species: t.species, family: t.family,
  spreads: t.rules.map((r) => ({ league: r.league, topN: Number(r.topN), maxLevel: r.maxLevel, bestBuddy: r.bestBuddy })) }));

function check(s: Setup, found: Found): void {
  const { entries } = plan(s.state);
  if (!entries.length) return;
  const st = s.state;
  const guards = guardsFor(st);
  const r = run({ id: 1, input: {
    entries, guards, own: extraTerms(st.extraGuards), extraTerms: st.catchDays ? [ageTerm(st.catchDays)!] : [], maxLen: clampLen(st.maxLen),
    keeperLevels: st.catchDays && st.fresh ? FRESH_LEVELS : undefined, prefer: st.prefer,
  } });
  if (r.error) found.missing.push(`${s.name}: ${r.error}`);
  else if (!r.outcome) found.missing.push(`${s.name}: no strings`);
  else if (!r.outcome.check.ok) found.missing.push(`${s.name}: ${r.outcome.check.failures[0]}`);
  else {
    const { wrong, missed } = wronglySelected(r.outcome.result.pieces.map((p) => translatePiece(p, ENGLISH)), cardsOf(st), 'english', !!st.catchDays && st.fresh);
    // Strings that select nothing of a form would pass as safe. The costume protection does hide Armored Mewtwo; the page says so.
    const none = missed.filter((id) => id !== 'mewtwo_armored');
    if (none.length) found.missing.push(`${s.name}: the strings select no ${none.join(', ')}`);
    if (wrong.length) found.unsafe.push(`${s.name}: selects ${wrong[0]}${wrong.length > 1 ? ` (and ${wrong.length - 1} more)` : ''}`);
  }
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

/**
 * Check every n-th setup starting at `shard`. Writes what it found to sweep-report/shard-<n>.txt (missing) and unsafe-<n>.txt,
 * an empty file when there is nothing: refresh-data.yml takes a file that isn't there for a shard that didn't finish.
 */
export function sweep(shard: number, of: number): Found {
  const found: Found = { missing: [], unsafe: [] };
  for (const s of setups().filter((_, i) => i % of === shard)) check(s, found);
  mkdirSync('sweep-report', { recursive: true });
  writeFileSync(`sweep-report/shard-${shard}.txt`, found.missing.map((f) => `- ${f}\n`).join(''));
  writeFileSync(`sweep-report/unsafe-${shard}.txt`, found.unsafe.map((f) => `- ${f}\n`).join(''));
  return found;
}

/**
 * Pokedex numbers whose forms differ in stats but that the search can't tell apart, as of Dec 2026. Their strings
 * keep anything that would be a keeper as any of the forms (safe, but the player may expect only the form picked).
 * A new one is worth a look: maybe the game's search can separate it, as it does genders and pumpkin sizes.
 */
export const KNOWN_INSEPARABLE = [386, 483, 484, 487, 641, 642, 645, 646, 718, 745, 905];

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
