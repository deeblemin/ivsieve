/**
 * Setups for all species keep what their rules say and nothing else, as worked out from the ranking files by code that shares nothing
 * with the site. The other checks look only for keepers that a string selects, so IVs kept for no reason went unseen: until January
 * 2027, Medicham's own best for Ultra League were kept under the rule of Mega Medicham.
 */
import { expect, it } from 'vitest';
import { runAll } from '../../src/app/all/job';
import { needsOf } from '../../src/app/all/solve';
import { RANKINGS } from '../../src/data/rankings';
import { allState, generalCards } from './all-species';
import { keptByNumber } from './second-opinion';

// Kanto ones become Alolan during some events only, so they also keep what that form needs: Pikachu and Pichu as Raichu's number does, Exeggcute as Exeggutor's.
const EVENTS: Record<number, number> = { 25: 26, 172: 26, 102: 103 };

it.each([['most', [100, 20, 20]], ['fewest', [20, 5, 5]]] as const)('%s: keeps exactly the IVs that the rules ask for', async (amount, numbers) => {
  const st = allState({ amount }, { keepHundo: false, keepFunctional: false, keepNundo: false });
  const needs = await needsOf(st, RANKINGS, async (tasks) => tasks.map(runAll)), cards = generalCards(numbers);
  const least = keptByNumber(cards), most = keptByNumber(cards, true), none = new Uint8Array(4096); // apart only in near ties for last place
  // Of the first and the last IV, 0/0/0 and 15/15/15, the other code says nothing: it always has them kept.
  const more = (a: Uint8Array, b: Uint8Array) => a.slice(1, 4095).reduce((n, v, k) => n + (v && !b[k + 1] ? 1 : 0), 0);
  const off = needs.map(({ dex, keep }) => ({ dex, extra: more(keep, most.get(EVENTS[dex] ?? dex) ?? none), missing: more(least.get(dex) ?? none, keep) })).filter((x) => x.extra || x.missing);
  expect(off).toEqual([]);
  expect(needs.length).toBeGreaterThan(800);
}, 240_000);
