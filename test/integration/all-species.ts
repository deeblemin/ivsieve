/** Setups for all species: their strings as copied, and what they keep, worked out here from the ranking files alone. */
import { readFileSync } from 'node:fs';
import { runAll, type AllTask } from '../../src/app/all/job';
import { solveAll, type AllOutcome } from '../../src/app/all/solve';
import type { AllState } from '../../src/app/all/wants';
import { wordsFor } from '../../src/app/i18n';
import { ageTerm, allPart, guardsFor, migrate, ownTerms, type AllPart, type State } from '../../src/app/state';
import { translatePiece } from '../../src/app/translate';
import { RANKINGS } from '../../src/data/rankings';
import { search, wronglySelected, type Card, type Spread } from './second-opinion';

export const allState = (all: Partial<AllPart> = {}, rest: Partial<State> = {}): AllState => migrate({ catchDays: 30, targets: [], ...rest, all: { ...allPart(), ...all } }) as AllState;
export async function build(st: AllState, lang = 'english'): Promise<AllOutcome & { texts: string[] }> {
  const words = wordsFor(lang);
  const o = await solveAll(st, RANKINGS, { guards: guardsFor(st), own: ownTerms(st), extraTerms: st.catchDays ? [ageTerm(st.catchDays)!] : [], maxLen: st.maxLen, words }, async (tasks: AllTask[]) => tasks.map(runAll));
  return { ...o, texts: o.pieces.map((p) => translatePiece(p, words)) };
}

// ---------- from here on, nothing of the site's: only the files
interface Files { open: Record<string, [string, number][]>; mega: Record<string, [string, number, number][]>; raid: { types: Record<string, number[]>; megas: Record<string, number[]> } }
const FILE: Files = JSON.parse(readFileSync('src/data/rankings.json', 'utf8'));
const ROWS: { id: string; dex: number; from?: number; mega?: string; base: { atk: number; def: number; hp: number } }[] = JSON.parse(readFileSync('src/data/species.json', 'utf8'));
/** The Pokédex number of a species. */
export const dexOf = (id: string) => ROWS.find((r) => r.id === id)!.dex;
const CAPS = { great: 1500, ultra: 2500 };
/** The CP of a perfect one at level 50. */
const most = (id: string) => { const { atk, def, hp } = ROWS.find((r) => r.id === id)!.base; return Math.floor(((atk + 15) * Math.sqrt(def + 15) * Math.sqrt(hp + 15) * 0.8403 ** 2) / 10); };
/** What the default rules keep at a level: [top, top in Master, the others], as cards of one species each. */
export function generalCards([top, master, rest]: readonly [number, number, number]): Card[] {
  const by = new Map<string, Spread[]>();
  const add = (id: string, league: Spread['league'], topN: number) => by.set(id, [...(by.get(id) ?? []), { league, topN }]);
  for (const league of ['great', 'ultra', 'master'] as const) {
    const lists: [string, number, number][] = [...FILE.open[league].map(([id, s], i): [string, number, number] => [id, s, i + 1]), ...(FILE.mega[league] ?? [])];
    for (const [id, score, place] of lists) {
      if (place <= 100) add(id, league, league === 'master' ? master : top); else if (league !== 'master' && (score >= 75 || most(id) >= 0.9 * CAPS[league])) add(id, league, rest);
    }
  }
  return [...by].map(([species, spreads]) => ({ species, family: true, spreads }));
}
/** The numbers whose 3-star ones stay by default: the ten best attackers of each type, the best Megas, and what those evolve from. */
export function raidNumbers(most = 10): number[] {
  const out = new Set([...Object.values(FILE.raid.types).flatMap((x) => x.slice(0, most)), ...Object.values(FILE.raid.megas).flat()]);
  for (const d of out) for (const r of ROWS) if (r.dex === d && r.from) out.add(r.from); // grows while it is read
  return [...out];
}
/** The protections were tested apart (second-opinion.test.ts), and this check has no reading for "no second attack". */
const bare = (text: string) => text.split('&').filter((t) => !/^!?@3?/.test(t)).join('&');
const BAR = (v: number) => (v === 15 ? 4 : v > 10 ? 3 : v > 5 ? 2 : v > 0 ? 1 : 0);

/** How many of these numbers' 3-star IVs with less than 15 Attack a string selects. */
export const freed = (texts: readonly string[], raid: readonly number[]) => {
  const tests = texts.map(bare).map((t) => search(t, 'english'));
  return raid.reduce((n, dex) => { for (let k = 0; k < 15 * 256; k++) { const iv = [k >> 8, (k >> 4) & 15, k & 15]; if (iv[0] + iv[1] + iv[2] >= 37 && tests.some((t) => t({ dex, words: new Set(), mega: [0], bars: iv.map(BAR), stars: 3, cp: 500, hp: 100, other: {} }))) n++; } return n; }, 0);
};

/** What these strings select that they must not, by the second opinion: PvP keepers, numbers no card sorts, and 3-star raid attackers (or those with 15 Attack). */
export function wrongly(texts: readonly string[], cards: readonly Card[], raid: readonly number[], numbers: readonly number[], lang = 'english', attack = 0) {
  const asked = texts.map(bare), sorted = new Set(numbers);
  const { wrong, sorted: found, missed } = wronglySelected(asked, cards, lang);
  // A number the strings sort although no ranking keeps any of it (too weak everywhere) is fine; one they don't say they sort is not.
  const bad = wrong.filter((w) => !w.endsWith('which nothing here sorts') || !sorted.has(dexOf(w.split(' ')[0])));
  const tests = asked.map((t) => search(t, lang));
  for (const dex of raid) for (let k = 0; k < 4096; k++) {
    const iv = [k >> 8, (k >> 4) & 15, k & 15], sum = iv[0] + iv[1] + iv[2];
    if (sum < 37 || sum === 45 || iv[0] < attack) continue;
    if (tests.some((t) => t({ dex, words: new Set(), mega: [0], bars: iv.map(BAR), stars: 3, cp: 500, hp: 100, other: {} }))) { bad.push(`#${dex} ${iv.join('/')}, a 3-star raid attacker`); break; }
  }
  return { wrong: bad, found, missed };
}
