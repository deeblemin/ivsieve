/** All species in one paste, at the longest length offered: checked as in all-species.test.ts, apart from it as it takes as long as two of those. */
import { expect, it } from 'vitest';
import { asksOf } from '../../src/app/all/wants';
import { RANKINGS } from '../../src/data/rankings';
import { allState, build, generalCards, raidNumbers, wrongly } from './all-species';

it('fits every species in one paste of 100,000 characters, and neither check finds a keeper in it', async () => {
  const st = allState({}, { maxLen: 100_000 }), o = await build(st);
  expect(o.wrong).toEqual([]);
  expect([o.pieces.length, o.out.length]).toEqual([1, 0]);
  expect(o.texts[0].length).toBeLessThanOrEqual(100_000);
  expect(o.pieces[0].dexes).toEqual(asksOf(st, RANKINGS).dexes);
  expect(wrongly(o.texts, generalCards([100, 20, 20]), raidNumbers(), o.pieces[0].dexes).wrong).toEqual([]);
}, 480_000);

it.each([[30_000, 'english'], [50_000, 'english'], [30_000, 'german'], [30_000, 'russian']])('fits them in one paste of %i characters in %s too', async (maxLen, lang) => {
  const st = allState({}, { maxLen }), o = await build(st, lang);
  expect(o.wrong).toEqual([]);
  expect([o.pieces.length, o.out.length]).toEqual([1, 0]);
  expect(o.texts[0].length).toBeLessThanOrEqual(maxLen);
  expect(o.pieces[0].dexes).toEqual(asksOf(st, RANKINGS).dexes);
}, 240_000);
