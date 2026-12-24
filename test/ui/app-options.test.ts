// @vitest-environment jsdom
/** Protections, Megas, the keeper breakdown and Options. (each file starts from a fresh page, so the files can run in parallel). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { verify, compile, ALL_LEVELS, type KeeperLevels } from '../../src/engine';
import { mon } from '../helpers';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, FRESH_LEVELS, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => {
  // These species can still evolve and can't reach Great League's cap: already confirmed, so their strings show.
  localStorage.setItem('ivsieve-under-cap-ok', JSON.stringify(['corsola_galarian|great', 'bulbasaur|great']));
  ({ clip } = await boot());
}, 60_000);

/** Independently re-check what is on screen against the state saved in the URL. */
function recheck(levels: KeeperLevels = ALL_LEVELS) {
  const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
  const { entries } = plan(st);
  const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  const v = verify(entries, pieces().map((text) => ({ text, note: '' })), dexInfo, levels, user);
  expect(v.failures).toEqual([]);
  return st;
}

describe('protections', () => {
  it('drops a protection when unticked and counts what is on', async () => {
    expect(pieces()[0]).toContain('!shiny');
    tick($('[data-guard="!shiny"]'), false);
    await settle();
    expect(pieces().join()).not.toContain('!shiny');
    expect($('#g-count').textContent).toBe(`${GUARD_LABELS.length - 1} on, 4 off: shiny, traded, built for Great or Ultra and 3 stars or better`);
    tick($('[data-guard="!shiny"]'), true);
    await settle();
    expect(pieces()[0]).toContain('!shiny');
  });
  it('explains how Shadow Pokémon are judged only when they are not protected', async () => {
    expect($('#shadow-hint').hidden).toBe(true);
    tick($('[data-guard="!shadow"]'), false);
    await settle();
    expect($('#shadow-hint').hidden).toBe(false);
    expect($('#shadow-hint').textContent).toMatch(/\+2 to each they would get from purifying/);
    tick($('[data-guard="!shadow"]'), true);
    await settle();
    expect($('#shadow-hint').hidden).toBe(true);
  });
  it('adds typed exclusions to every paste and still verifies', async () => {
    type($('#o-extra'), '!#pvp&!traded');
    await settle();
    for (const p of pieces()) expect(p.endsWith('&!#pvp&!traded')).toBe(true);
    recheck();
    type($('#o-extra'), '');
    await settle();
  });
});

describe('megas and paste preference', () => {
  it('explains a Mega target and keeps working on the stored form', async () => {
    const sp = $<HTMLInputElement>('[data-t="0"][data-k="speciesName"]');
    type(sp, 'Medicham (Mega)');
    await settle();
    expect($('[data-fam="0"]').textContent).toMatch(/Ranked with Medicham \(Mega\)'s stats\. The strings sort regular Medicham/);
    expect(pieces()[0].startsWith('307,308&')).toBe(true);
    type(sp, 'Azumarill');
    await settle();
    expect($('[data-fam="0"]').textContent).not.toMatch(/Mega/);
  });
  it('remembers the paste preference, asked for once there are several species', async () => {
    expect($('#o-prefer')).toBeNull();
    $('#add').click();
    await settle();
    type($('#o-prefer'), 'left');
    await settle();
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).prefer).toBe('left');
    type($('#o-prefer'), 'pastes');
    await settle();
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).prefer).toBe('pastes');
    $('[data-del="1"]').click();
    await settle();
  });
});

describe('keeper count breakdown', () => {
  it('explains where the keeper total comes from, including best buddy extras', async () => {
    const box = $('.why-count');
    expect(box.querySelector('summary')!.textContent).toMatch(/What makes up the [\d,]+ keeper IVs/);
    const total = +$('.facts div:nth-child(3) b').textContent!.replace(/,/g, '');
    const sum = () => [...$$('.why-count li b')].reduce((a, b) => a + +b.textContent!.replace(/,/g, ''), 0);
    expect(sum()).toBe(total);
    const sp = $<HTMLInputElement>('[data-t="0"][data-k="speciesName"]');
    type(sp, 'Corsola (Galarian)');
    await settle();
    expect($('.why-count').textContent).toMatch(/138 keeper IVs/);
    expect($('.why-count').textContent).toMatch(/100 for Great top 100/);
    expect($('.why-count').textContent).toMatch(/35 more for Great top 100 as a best buddy \(up to level 51\)/);
    expect($('.why-count').textContent).toMatch(/A best buddy is one level higher/);
    expect(sum()).toBe(+$('.facts div:nth-child(3) b').textContent!.replace(/,/g, ''));
    tick($('[data-t="0"][data-r="0"][data-k="bestBuddy"]'), false);
    await settle();
    expect($('.why-count').textContent).not.toMatch(/best buddy/);
    tick($('[data-t="0"][data-r="0"][data-k="bestBuddy"]'), true);
    // Mega Sableye has two IVs tied for 100th place: the list shows 100 plus the tie, never "101 for top 100".
    type(sp, 'Sableye (Mega)');
    await settle();
    expect($('.why-count').textContent).toMatch(/100 for Great top 100/);
    expect($('.why-count').textContent).toMatch(/1 more tied for 100th place/);
    expect($('.why-count').textContent).not.toMatch(/101 for/);
    expect($('.why-count').textContent).toMatch(/Tied IVs have exactly the same stats/);
    expect(sum()).toBe(+$('.facts div:nth-child(3) b').textContent!.replace(/,/g, ''));
    // Ranking by bulk ignores Attack, so ties are common there too (Bulbasaur: 112 IVs share the top 100).
    type(sp, 'Bulbasaur');
    await settle();
    tick($('[data-t="0"][data-r="0"][data-k="bestBuddy"]'), false);
    type($('select[data-t="0"][data-r="0"][data-k="rankBy"]'), 'bulk');
    await settle();
    expect($('.why-count').textContent).toMatch(/100 for Great top 100 bulk/);
    expect($('.why-count').textContent).toMatch(/12 more tied for 100th place/);
    type($('select[data-t="0"][data-r="0"][data-k="rankBy"]'), 'product');
    tick($('[data-t="0"][data-r="0"][data-k="bestBuddy"]'), true);
    type(sp, 'Azumarill');
    await settle();
  });
});

describe('options', () => {
  it('offers longer limits and runs the paste test at that length', async () => {
    type($('#o-len'), '20000');
    await settle();
    expect(localStorage.getItem('ivsieve-max-len')).toBe('20000'); // the device's own: links don't carry it
    expect($('.canary summary').textContent).toMatch(/20,000 characters/);
    for (const p of pieces()) expect(p.length).toBeLessThanOrEqual(20000);
    recheck();
  });
  it('accepts a custom limit in range', async () => {
    type($('#o-len'), 'custom');
    await settle();
    const box = $<HTMLInputElement>('#o-max');
    expect(box.value).toBe('20000'); // starts at the limit in use, which picking Custom… alone doesn't change
    expect(localStorage.getItem('ivsieve-max-len')).toBe('20000');
    type(box, '1200');
    await settle();
    for (const p of pieces()) expect(p.length).toBeLessThanOrEqual(1200);
    recheck();
    type($('#o-len'), '5000');
    await settle();
    expect($('#o-max')).toBeNull();
  });
  it('filters by catch age in days, with fresh-catch mode only when an age is set', async () => {
    expect($<HTMLInputElement>('#o-fresh').disabled).toBe(true);
    type($('#o-days'), '1');
    await settle();
    expect(pieces().every((p) => p.includes('&age0&'))).toBe(true);
    expect($('#o-days-hint').textContent).toMatch(/age0: caught in the last 24 hours/);
    expect($<HTMLInputElement>('#o-fresh').disabled).toBe(false);
    type($('#o-days'), '7');
    await settle();
    expect(pieces().every((p) => p.includes('&age0-6&'))).toBe(true);
    expect($('.review > code.mini').textContent).toBe('183,184,298&age0-6&!#sieve');
    expect($('.review').textContent).toMatch(/caught in the last 7 days/);
    expect($('#o-days-hint').textContent).toMatch(/age0-6: caught in the last 7 days/);
    recheck();
    tick($('#o-fresh'), true);
    await settle();
    expect($('.checked').textContent).toMatch(/whole level from 1 to 35/);
    recheck(FRESH_LEVELS);
    type($('#o-days'), '');
    await settle();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
    expect($<HTMLInputElement>('#o-fresh').disabled).toBe(true);
    expect(pieces().join()).not.toMatch(/age\d/);
  });
  it('flashes the bottom bar when the strings change', async () => {
    $('#bar').classList.remove('flash');
    tick($('#o-func'), false);
    await settle();
    expect($('#bar').classList.contains('flash')).toBe(true);
    tick($('#o-func'), true);
    await settle();
  });
  it('collector toggles change the keeper count', async () => {
    const count = () => $('[data-ksum="0"]').textContent;
    const before = count();
    tick($('#o-nundo'), false);
    await settle();
    expect(count()).not.toBe(before);
    tick($('#o-nundo'), true);
    await settle();
    expect(count()).toBe(before);
  });
});
