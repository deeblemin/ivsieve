/**
 * Numbers typed into the page. A value the page can't read must never quietly become "no limit" or "keep none":
 * the field says what's wrong and the strings wait until it's fixed. Pure, so it is unit tested.
 */
import { n as num } from './num';
import { EXTRA_OK, MAX_DAYS, MAX_EXTRA, MAX_LEN, MIN_LEN, SHORT, inLeague, rule, spreadName, typedTerms, type Rule, type State } from './state';

type RuleField = keyof Rule & string;
/** Whole numbers only. */
const WHOLE = new Set<RuleField>(['topN', 'cpMin']);
const LABELS: Partial<Record<RuleField, string>> = {
  topN: 'How many', cpMin: 'Min CP', topAtkMin: 'Min Attack',
  atkMin: 'Attack at least', atkMax: 'Attack at most', defMin: 'Defense at least', defMax: 'Defense at most',
  hpMin: 'HP at least', hpMax: 'HP at most', productMin: 'Stat product at least', bulkMin: 'Bulk product at least',
};
/** The fields each kind of spread uses (fields of the other kind are kept but ignored). */
const USED: Record<Rule['mode'], RuleField[]> = {
  top: ['topN', 'topAtkMin', 'cpMin'],
  stats: ['cpMin', 'atkMin', 'atkMax', 'defMin', 'defMax', 'hpMin', 'hpMax', 'productMin', 'bulkMin'],
};

/** Not shown for Master League (see minCp). */
const hidden = (r: Rule, key: RuleField) => key === 'cpMin' && r.league === 'master';

/** A spread with only the fields it uses: the others keep what was typed there for later, and change nothing. Whatever asks
 * whether two spreads keep the same compares these. */
export function inUse(r: Rule): Rule {
  const out = { ...rule(r.league), maxLevel: r.maxLevel, bestBuddy: r.bestBuddy, mode: r.mode, ...(r.mode === 'top' ? { rankBy: r.rankBy } : {}) };
  for (const k of USED[r.mode]) if (!hidden(r, k)) (out as Record<string, unknown>)[k] = r[k];
  return out;
}

/**
 * Whole-number fields with a range: the one place their limits live, so the check, its message and the
 * error list all agree. A value outside the range is an error to fix, never silently moved into it.
 * blank: what an empty field means, or null when it must be filled in.
 */
export interface Bound { label: string; min: number; max: number; blank: string | null }
export const BOUNDS = {
  topN: { label: 'How many', min: 1, max: 4096, blank: null },
  catchDays: { label: 'Caught within (days)', min: 1, max: MAX_DAYS, blank: 'Leave it blank for any age.' },
  maxLen: { label: 'Characters per paste', min: MIN_LEN, max: MAX_LEN, blank: null },
} satisfies Record<string, Bound>;
/** What's wrong with a typed value for a field with a range, or null if it's fine. */
export function boundProblem(value: string, b: Bound): string | null {
  const v = value.trim();
  if (v === '' && b.blank) return null;
  const n = /^\d+$/.test(v) ? Number(v) : NaN;
  return n >= b.min && n <= b.max ? null : `Use a whole number from ${num(b.min)} to ${num(b.max)}.${b.blank ? ` ${b.blank}` : ''}`;
}

/** What's wrong with a typed number, or null if it's fine (blank is fine: no limit). */
export function numberProblem(value: string, whole: boolean): string | null {
  const v = value.trim();
  if (v === '') return null;
  if (value.length > 12) return 'Use at most 12 characters.'; // as many as are saved (see cleanRule)
  if (whole) return /^\d+$/.test(v) ? null : 'Use a whole number, digits only (for example 1490).';
  return /^\d+(\.\d+)?$/.test(v) || /^\.\d+$/.test(v) ? null : 'Use a number, with a point for decimals (for example 103.5).';
}

/** What's wrong with the extra search terms, or null. The same rules as migrate(), so nothing accepted here is lost on a reload. */
export const extraProblem = (value: string): string | null => (!EXTRA_OK.test(value) ? "Use only what a search can: letters, digits, spaces and ! & | , ; : - + # @ * . '"
  : typedTerms(value).length > MAX_EXTRA ? `At most ${MAX_EXTRA} characters: this is ${num(typedTerms(value).length)}.` : null);

/** Text from a full-width keyboard (７, ！) as the page and the game read it. */
/** Thai "ำ" and Hindi letters with a dot (फ़) stay as typed: NFKC would split them in two, and the game may not find the word then. */
export const halfWidth = (value: string) => value.replace(/[^\u0e33\u0958-\u095f]+/g, (x) => x.normalize('NFKC'));

/** Days for "caught within (days)": blank, or 1 (the last 24 hours) to 3,650. */
export const daysProblem = (value: string): string | null => boundProblem(value, BOUNDS.catchDays);

export interface FieldProblem { ti: number; ri: number; key: RuleField; message: string; where: string }

/**
 * Every spread field in use that can't be read, or that leaves nothing to keep, with where it is. A spread that keeps
 * nothing is always a slip (14900 for 1490), and its strings would select the whole species.
 * keepsNone: whether a spread keeps no IVs at all, optionally with one of its fields blank.
 */
export function ruleProblems(state: State, speciesName: (id: string) => string | undefined, keepsNone: (ti: number, ri: number, blank?: RuleField) => boolean = () => false): FieldProblem[] {
  const out: FieldProblem[] = [];
  state.targets.forEach((t, ti) => (t.how ? [] : t.rules).forEach((r, ri) => { // an exception that keeps none, or is left alone, has no rules in use
    const before = out.length;
    const where = (key: RuleField) => `${speciesName(t.species) ?? 'A species'}, ${inLeague(spreadName(t.rules, ri) || SHORT[r.league])}: ${LABELS[key] ?? key}`;
    for (const key of USED[r.mode]) {
      if (hidden(r, key)) continue;
      const value = String(r[key] ?? '');
      const message = key === 'topN' ? boundProblem(value, BOUNDS.topN) : numberProblem(value, WHOLE.has(key));
      if (message) out.push({ ti, ri, key, message, where: where(key) });
    }
    if (out.length > before || !keepsNone(ti, ri)) return;
    // The field to blame: one that alone rules everything out, or else the first that is set.
    const set = USED[r.mode].filter((key) => key !== 'topN' && !hidden(r, key) && String(r[key] ?? '').trim());
    const key = set.find((k) => !keepsNone(ti, ri, k)) ?? set[0];
    if (key) out.push({ ti, ri, key, message: `No ${speciesName(t.species) ?? 'Pokémon'} can meet this${set.length > 1 ? ' together with the other limits' : ''}, so nothing would be kept.`, where: where(key) });
  }));
  return out;
}
