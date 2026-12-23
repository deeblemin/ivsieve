// @vitest-environment jsdom
/** Stat limits belong to the species they were set for: another species never starts with them, shown or hidden. */
import { beforeEach, describe, expect, it } from 'vitest';
import { $, $$, reopen, settle, type } from './setup';
import { decodeState, encodeState, example, rule, type Rule } from '../../src/app/state';

const now = () => decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
const open = (species: string, ...rules: Partial<Rule>[]) => {
  const targets = [{ species, family: true, rules: rules.map((r) => ({ ...rule(), ...r })) }];
  return reopen('#s=' + encodeState({ ...example(), targets }));
};
const pick = async (name: string) => { type($('#sp-0'), name); await settle(); };
const mode = async (to: string) => {
  const el = $<HTMLSelectElement>('[data-k="mode"]');
  el.value = to;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
};
const shown = (k: string) => $<HTMLInputElement>(`[data-k="${k}"]`).value;
const LIMITS = { atkMin: '100', atkMax: '125', defMin: '130', defMax: '160', hpMin: '120', hpMax: '150', productMin: '2000', bulkMin: '17000' };

beforeEach(() => localStorage.clear());

describe('stat limits and the species they are for', () => {
  it('are gone after another species is picked, even while the card keeps the best IVs', async () => {
    await open('medicham', { ...LIMITS, mode: 'top', topAtkMin: '105' });
    await pick('Azumarill');
    expect(now().targets[0].rules[0]).toEqual(rule());
    await mode('stats');
    for (const k of Object.keys(LIMITS)) expect(shown(k), k).toBe('');
  });
  it('never decide what another species transfers: with none set, nothing of it goes', async () => {
    await open('medicham', { mode: 'stats', atkMin: '105', cpMin: '1490' });
    expect($$('[data-copy]')).not.toHaveLength(0);
    await pick('Umbreon');
    expect(now().targets[0].rules[0]).toEqual({ ...rule(), mode: 'stats', cpMin: '1490' }); // a Min CP is about the league, not the species
    await pick('Mewtwo');
    expect(shown('atkMin')).toBe('');
  });
  it('come back with their species, so typing through another name or going back loses nothing', async () => {
    await open('medicham', { mode: 'stats', atkMin: '105' });
    await pick('Mew');
    expect(shown('atkMin')).toBe('');
    await pick('Medicham');
    expect(shown('atkMin')).toBe('105');
    expect(now().targets[0].rules[0].atkMin).toBe('105');
  });
  it('stay when the league, the kind of rule or nothing changes', async () => {
    await open('medicham', { mode: 'stats', atkMin: '105' });
    await mode('top');
    await mode('stats');
    $<HTMLButtonElement>('[data-league="ultra"]').click();
    await settle();
    await pick('Medicham');
    expect(now().targets[0].rules[0].atkMin).toBe('105');
  });
  it('are not handed to its evolution or to species added beside it', async () => {
    await open('charcadet', { mode: 'top', topAtkMin: '90', atkMin: '90' });
    $<HTMLButtonElement>('[data-evo-to="0|ceruledge"]').click();
    await settle();
    expect(now().targets[0]).toMatchObject({ species: 'ceruledge', rules: [rule()] });
    await open('salamence', { mode: 'stats', atkMin: '120' });
    $<HTMLButtonElement>('[data-evo-add="0|shelgon"]').click();
    await settle();
    expect(now().targets.map((t) => [t.species, t.rules[0].mode, t.rules[0].atkMin])).toEqual([['salamence', 'stats', '120'], ['shelgon', 'stats', '']]);
  });
});
