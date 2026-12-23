// @vitest-environment jsdom
/** "Also cover its earlier evolutions" covers what the target evolves from, never later evolutions. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle } from './setup';
import { verify, ALL_LEVELS } from '../../src/engine';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

function recheck() {
  const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
  const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  expect(verify(plan(st).entries, pieces().map((text) => ({ text, note: '' })), dexInfo, ALL_LEVELS, user).failures).toEqual([]);
}
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  localStorage.setItem('ivsieve-under-cap-ok', JSON.stringify(['bagon|great'])); // Bagon can't reach the cap: confirmed
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'shelgon', family: true, rules: [rule('great')] }, { species: 'bagon', family: true, rules: [rule('great')] }, { species: 'obstagoon', family: true, rules: [rule('great')] }, { species: 'mr_rime', family: true, rules: [rule('great')] }, { species: 'raichu_alolan', family: true, rules: [rule('great')] }, { species: 'mr_mime', family: true, rules: [rule('great')] }, { species: 'stunfisk', family: true, rules: [rule('great')] }, { species: 'stunfisk_galarian', family: true, rules: [rule('great')] }] })}`);
  await settle();
}, 60_000);

describe('earlier evolutions', () => {
  it('says what a target covers and what it leaves alone', () => {
    expect($('[data-fam="0"]').textContent).toContain("Also covers Bagon: it keeps its IVs when it evolves.");
    expect($('[data-fam="1"]').textContent).toBe("Covers only Bagon: the game's data lists nothing that evolves into it.");
  });
  it('covers the regional line a species evolves from, not the original forms', () => {
    expect($('[data-fam="2"]').textContent).toContain('Also covers Linoone (Galarian) and Zigzagoon (Galarian): they keep their IVs when they evolve.');
    expect($('[data-fam="3"]').textContent).toContain('Also covers Mr. Mime (Galarian): it keeps its IVs when it evolves.');
    expect($('[data-fam="4"]').textContent).toBe('Pikachu can evolve into Raichu (Alolan) only during some events, if at all, so this card leaves Pikachu alone.');
    expect($('[data-fam="5"]').textContent).toMatch(/^Also covers Mime \(Jr\): /);
    const text = pieces().join('\n');
    expect(text).not.toMatch(/(^|&)!galar(&|$)/m); // Obstagoon and Mr. Rime strings pick the Galarian line
  });
  it('passes the safety check', () => { expect(pieces().length).toBeGreaterThan(0); recheck(); });
  it('never selects a later evolution', () => {
    const text = pieces().join('\n');
    expect(text).toMatch(/\b371\b/);
    expect(text).not.toMatch(/\b373\b/);
  });
});
