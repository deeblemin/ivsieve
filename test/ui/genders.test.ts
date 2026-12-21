// @vitest-environment jsdom
/** A species with separate male and female entries: the strings stick to the gender picked. */
import { beforeAll, describe, expect, it } from 'vitest';
import { boot, pieces, settle } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { verify, ALL_LEVELS } from '../../src/engine';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'indeedee_female', family: true, rules: [rule('great')] }] })}`);
  await settle();
}, 60_000);

describe('genders', () => {
  it('selects only females for a female target, and passes the safety check', () => {
    expect(pieces().length).toBeGreaterThan(0);
    for (const p of pieces()) expect(p).toMatch(/(^|&)female(&|$)/);
    const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
    const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
    expect(verify(plan(st).entries, pieces().map((text) => ({ text, note: '' })), dexInfo, ALL_LEVELS, user).failures).toEqual([]);
  });
});
