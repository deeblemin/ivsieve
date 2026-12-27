// @vitest-environment jsdom
/** Controls that could let keepers go: each says so and can be undone, and starting over never protects less. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { decodeState, encodeState, example, guardsFor, rule } from '../../src/app/state';
import { plan } from '../../src/app/plan';
import { ALL_LEVELS, verify } from '../../src/engine';
import { dexInfo } from '../../src/data';

const target = (species: string) => ({ species, family: true, rules: [rule('great'), { ...rule('ultra'), topN: '37' }] });
const now = () => decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
const league = (l: string, i = 0) => $<HTMLButtonElement>(`[data-addrule="${i}"][data-league="${l}"]`);
const leagues = () => now().targets[0].rules.map((r) => `${r.league} ${r.topN}`);
beforeAll(async () => { await boot(`#s=${encodeState({ ...example(), catchDays: 5, extraGuards: '!hatched', guardsOn: ['!traded'], targets: [target('swampert'), target('medicham')] })}`); $('[data-toggle="0"]').click(); await settle(); }, 60_000);

describe('the league switches', () => {
  it('turning one off says its best are no longer kept, and Undo brings back its own numbers', async () => {
    expect(league('ultra').getAttribute('aria-pressed')).toBe('true');
    league('ultra').click();
    await settle();
    expect(leagues()).toEqual(['great 100']);
    expect($('#toast').textContent).toContain('Ultra League is off, so its best are no longer kept.');
    $('#undo').click();
    await settle();
    expect(leagues()).toEqual(['great 100', 'ultra 37']);
  });
  it('the last one on stays on, and one turned on again has its own numbers', async () => {
    league('ultra').click();
    await settle();
    expect(league('great').getAttribute('aria-disabled')).toBe('true');
    league('great').click();
    await settle();
    expect(leagues()).toEqual(['great 100']);
    const said = () => $('.leagues .hint').textContent;
    expect(said()).toBe('Great League is the only one on, so it stays on until you tap another.'); // a tap that did nothing, and said nothing, looks broken
    league('ultra').click();
    await settle();
    expect(leagues()).toEqual(['great 100', 'ultra 37']);
    expect(said()).toMatch(/^Tap every league you play/);
  });
});

describe('before Copy', () => {
  it('everything to do or choose first comes before the first Copy button, none of it folded', async () => {
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), false);
    await settle();
    const copy = $('[data-copy]'), before = (el: Element) => !!(el.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (const el of [...$$('#result .warn'), ...$$('#before [data-days], #go-keep')]) {
      expect(before(el) || el.closest('.piece')).toBeTruthy();
      expect(el.closest('details'), el.textContent!).toBeNull();
    }
    expect($('#result .warn').textContent).toContain('Not protected in this setup: Shiny');
  });
});

describe('Start fresh', () => {
  it('clears the species, keeps every added protection, and turns the usual ones back on', async () => {
    tick($<HTMLInputElement>('#o-hundo'), false);
    type($<HTMLSelectElement>('#o-shadows'), 'both');
    await settle();
    const was = now();
    $('#start-fresh').click();
    await settle();
    const st = now();
    expect(st.targets.map((t) => t.species)).toEqual(['']);
    expect(st.guardsOff).toEqual([]);
    expect(guardsFor(st)).toEqual(guardsFor(example()));
    expect([st.keepHundo, st.keepFunctional, st.keepNundo, st.fresh]).toEqual([true, true, true, false]);
    expect([st.extraGuards, st.guardsOn, st.catchDays]).toEqual(['!hatched', ['!traded'], 5]);
    expect(pieces()).toEqual([]);
    $('#undo').click();
    await settle();
    expect(now()).toEqual(was);
    expect(verify(plan(now()).entries, pieces().map((text) => ({ text, note: '' })), dexInfo, ALL_LEVELS, []).failures).toEqual([]);
  });
});
