/**
 * Numbers typed into the page. A value the page can't read must never quietly become "no limit" or "keep none":
 * the field says what's wrong and the strings wait until it's fixed. Pure, so it is unit tested.
 */
import { MAX_DAYS, MAX_LEN, MIN_LEN, SHORT, spreadName, type Rule, type State } from './state';

type RuleField = keyof Rule & string;
/** Whole numbers only. */
const WHOLE = new Set<RuleField>(['topN', 'cpMin']);
const LABELS: Partial<Record<RuleField, string>> = {
  topN: 'How many (N)', cpMin: 'Min CP', topAtkMin: 'Min Attack',
  atkMin: 'Attack at least', atkMax: 'Attack at most', defMin: 'Defense at least', defMax: 'Defense at most',
  hpMin: 'HP at least', hpMax: 'HP at most', productMin: 'Stat product at least', bulkMin: 'Bulk product at least',
};
/** The fields each kind of spread uses (fields of the other kind are kept but ignored). */
const USED: Record<Rule['mode'], RuleField[]> = {
  top: ['topN', 'topAtkMin', 'cpMin'],
  stats: ['cpMin', 'atkMin', 'atkMax', 'defMin', 'defMax', 'hpMin', 'hpMax', 'productMin', 'bulkMin'],
};

/**
 * Whole-number fields with a range: the one place their limits live, so the check, its message and the
 * error list all agree. A value outside the range is an error to fix, never silently moved into it.
 * blank: what an empty field means, or null when it must be filled in.
 */
export interface Bound { label: string; min: number; max: number; blank: string | null }
export const BOUNDS = {
  topN: { label: 'How many (N)', min: 1, max: 4096, blank: null },
  catchDays: { label: 'Caught in the last … days', min: 1, max: MAX_DAYS, blank: 'Leave it blank for any age.' },
  maxLen: { label: 'Characters per paste', min: MIN_LEN, max: MAX_LEN, blank: null },
} satisfies Record<string, Bound>;
const num = (x: number) => x.toLocaleString('en-US');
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
  if (whole) return /^\d+$/.test(v) ? null : 'Use a whole number, digits only (for example 1490).';
  return /^\d+(\.\d+)?$/.test(v) || /^\.\d+$/.test(v) ? null : 'Use a number, with a point for decimals (for example 103.5).';
}

/** Days for "caught in the last … days": blank, or 1 (the last 24 hours) to 3,650. */
export const daysProblem = (value: string): string | null => boundProblem(value, BOUNDS.catchDays);

export interface FieldProblem { ti: number; ri: number; key: RuleField; message: string; where: string }

/** Every spread field in use that can't be read, with where it is. */
export function ruleProblems(state: State, speciesName: (id: string) => string | undefined): FieldProblem[] {
  const out: FieldProblem[] = [];
  state.targets.forEach((t, ti) => t.rules.forEach((r, ri) => {
    for (const key of USED[r.mode]) {
      if (key === 'cpMin' && r.league === 'master') continue; // not shown for Master League
      const value = String(r[key] ?? '');
      const message = key === 'topN' ? boundProblem(value, BOUNDS.topN) : numberProblem(value, WHOLE.has(key));
      if (message) out.push({ ti, ri, key, message, where: `${speciesName(t.species) ?? 'A species'}, ${spreadName(t.rules, ri) || SHORT[r.league]} League: ${LABELS[key] ?? key}` });
    }
  }));
  return out;
}
