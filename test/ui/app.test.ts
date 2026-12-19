// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { verify, compile, ALL_LEVELS } from '../../src/engine';
import { mon } from '../helpers';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => { ({ clip } = await boot()); }, 60_000);

/** Independently re-check what is on screen against the state saved in the URL. */
function recheck(levels: readonly number[] = ALL_LEVELS) {
  const st = decodeState(new URLSearchParams(location.search).get('s')!);
  const { entries } = plan(st);
  const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  const v = verify(entries, pieces().map((text) => ({ text, note: '' })), dexInfo, levels, user);
  expect(v.failures).toEqual([]);
  return st;
}

describe('first load', () => {
  it('shows the example species and its strings', () => {
    expect($('.card h3').textContent).toBe('Azumarill');
    expect($$('.rule')).toHaveLength(1);
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great League spread']);
    expect($('[data-delrule]')).toBeNull(); // the only spread can't be removed
    expect(pieces().length).toBeGreaterThan(0);
    expect($('.ok').textContent).toMatch(/no keeper IV matches any string, at any level from 1 to 51/);
    expect($('.facts').textContent).toMatch(/left to check/);
  });
  it('keeps every paste within the limit and says how long it is', () => {
    for (const [i, p] of pieces().entries()) {
      expect(p.length).toBeLessThanOrEqual(4999);
      expect($$('.phead .meta')[i].textContent).toBe(`${p.length.toLocaleString('en-US')} of 4,999 characters`);
    }
  });
  it('shows how each paste must end, taken from its real ending', () => {
    for (const [i, p] of pieces().entries()) {
      const end = $$('.endcheck code')[i].textContent!.replace(/^…/, '');
      expect(end.length).toBeGreaterThan(8);
      expect(p.endsWith(end)).toBe(true);
    }
  });
  it('passes an independent safety check of what is on screen', () => { recheck(); });
  it("asks browser translation to leave every search string as it is", () => {
    const codes = [...document.querySelectorAll('code')];
    expect(codes.length).toBeGreaterThan(0);
    for (const c of codes) expect(c.getAttribute('translate'), c.textContent ?? '').toBe('no');
  });
  it('marks the example on a first visit and explains the essentials in place', () => {
    expect($('.example-note').textContent).toMatch(/This is an example/);
    expect($('[data-fam="0"]').textContent).toBe('Also covers Marill and Azurill: they keep their IVs when they evolve.');
    expect($('.steps').textContent).toMatch(/Select All, transfer/);
    expect($('.left-explain').textContent).toMatch(/appraise by hand/);
    expect($('#session #o-days')).not.toBeNull(); // the catch-age setting sits with the species, not in Options
    expect($('#opts #o-days')).toBeNull();
  });
  it('puts the settings in the URL, but saves nothing on the device until something changes', () => {
    expect(location.search).toMatch(/^\?s=/);
    expect(localStorage.getItem('ivsieve2')).toBeNull();
    expect(localStorage.getItem('ivsieve-setups')).toBeNull();
  });
  it('fills the bottom bar summary', () => {
    expect($('#bar').hidden).toBe(false);
    expect($('#bar-text').textContent).toMatch(/^\d+ pastes? · \d+\.\d% left to check$/);
    expect($('#bar-go').textContent).toMatch(/^Jump to strings [↑↓]$/);
    $<HTMLButtonElement>('#bar-go').click();
    expect(window.scrollTo).toHaveBeenCalled();
    expect(document.activeElement).toBe($('#result'));
    expect($('#result').classList.contains('arrived')).toBe(true);
  });
});

describe('copying', () => {
  it('copies the exact paste and marks it done', async () => {
    $<HTMLButtonElement>('[data-copy="0"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe(pieces()[0]);
    expect($('.piece').classList.contains('done')).toBe(true);
    expect($('[data-copy="0"]').textContent).toMatch(/Copied paste 1 ✓/);
  });
  it('copies a share link', async () => {
    $<HTMLButtonElement>('#share').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe(location.href);
  });
  it('offers a tag, review, then transfer path with the right searches', async () => {
    expect($('.review summary').textContent).toMatch(/Tag, review, then transfer/);
    expect($$('.review code.mini').map((c) => c.textContent)).toEqual(['183,184,298&!#sieve', '#sieve']);
    $<HTMLButtonElement>('[data-xcopy="0"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe('183,184,298&!#sieve');
    $<HTMLButtonElement>('[data-xcopy="1"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe('#sieve');
    // in the search model: after tagging what the strings select, the review shows exactly the rest
    const tagged = compile(pieces()[0]);
    const review = compile('183,184,298&!#sieve');
    for (const iv of [[15, 15, 15], [0, 15, 15], [15, 0, 0], [7, 7, 7]] as const) {
      const m = mon(iv, { cp: 900, hp: 120 });
      const selected = tagged(m);
      if (selected) m.tags.add('sieve');
      expect(review(m)).toBe(!selected);
    }
  });
  it('copies a paste test of the chosen length', async () => {
    expect($('.canary summary').textContent).toMatch(/4,999 characters/);
    $<HTMLButtonElement>('.canary [data-canary]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toHaveLength(4999);
  });
  it('says to run the paste test at 20,000 before switching to that limit', () => {
    expect($('#result').textContent).toMatch(/With a 20,000-character limit.*Only switch if the paste test passes on your device at 20,000 characters/s);
    expect($$('#result [data-canary]')).toHaveLength(1);
  });
});

describe('protections', () => {
  it('drops a protection when unticked and counts what is on', async () => {
    expect(pieces()[0]).toContain('!shiny');
    tick($('[data-guard="!shiny"]'), false);
    await settle();
    expect(pieces().join()).not.toContain('!shiny');
    expect($('#g-count').textContent).toBe('13 of 14 on');
    tick($('[data-guard="!shiny"]'), true);
    await settle();
    expect(pieces()[0]).toContain('!shiny');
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
    expect($('[data-fam="0"]').textContent).toMatch(/Ranked by Medicham \(Mega\) stats\. The strings sort regular Medicham/);
    expect(pieces()[0].startsWith('307,308&')).toBe(true);
    type(sp, 'Azumarill');
    await settle();
    expect($('[data-fam="0"]').textContent).not.toMatch(/Mega/);
  });
  it('remembers the paste preference', async () => {
    type($('#o-prefer'), 'left');
    await settle();
    expect(decodeState(new URLSearchParams(location.search).get('s')!).prefer).toBe('left');
    type($('#o-prefer'), 'pastes');
    await settle();
    expect(decodeState(new URLSearchParams(location.search).get('s')!).prefer).toBe('pastes');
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
    expect($('.why-count').textContent).toMatch(/35 more for Great top 100 as a best buddy \(level 51\)/);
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
    expect(decodeState(new URLSearchParams(location.search).get('s')!).maxLen).toBe(20000);
    expect($('.canary summary').textContent).toMatch(/20,000 characters/);
    for (const p of pieces()) expect(p.length).toBeLessThanOrEqual(20000);
    recheck();
  });
  it('accepts a custom limit, clamped to a sane range', async () => {
    type($('#o-len'), 'custom');
    await settle();
    const box = $<HTMLInputElement>('#o-max');
    expect(box.value).toBe('7500');
    type(box, '300');
    await settle();
    for (const p of pieces()) expect(p.length).toBeLessThanOrEqual(300);
    recheck();
    type($('#o-len'), '4999');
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
    expect($('.review code.mini').textContent).toBe('183,184,298&age0-6&!#sieve');
    expect($('.review li:nth-child(2)').textContent).toMatch(/caught in the last 7 days/);
    expect($('#o-days-hint').textContent).toMatch(/age0-6: caught in the last 7 days/);
    recheck();
    tick($('#o-fresh'), true);
    await settle();
    expect($('.ok').textContent).toMatch(/whole level from 1 to 35/);
    recheck(Array.from({ length: 35 }, (_, i) => i + 1));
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

describe('species and rules', () => {
  it('adds a species by name and builds strings for both', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    expect($$('.card')).toHaveLength(2);
    type($$<HTMLInputElement>('[data-k="speciesName"]')[1], 'Medicham');
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect(pieces().join()).toMatch(/(^|[,&!])308([,&]|$)/);
    recheck();
  });
  it('ignores names that are not species, and says so when leaving the box', async () => {
    const el = $$<HTMLInputElement>('[data-k="speciesName"]')[1];
    el.focus();
    type(el, 'Medizzzz');
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect($$('[data-shint]')[1].textContent).toMatch(/Nothing matches "Medizzzz"/);
    expect($$('[data-shint]')[1].classList.contains('warn')).toBe(false);
    el.blur();
    expect($$('[data-shint]')[1].textContent).toMatch(/still using Medicham/);
    expect($$('[data-shint]')[1].classList.contains('warn')).toBe(true);
    type(el, 'medicham');
    expect($$('[data-shint]')[1].textContent).toBe('');
  });
  it('suggests species as you type, forgiving typos, and picks with the keyboard or a tap', async () => {
    const el = $$<HTMLInputElement>('[data-k="speciesName"]')[1];
    el.focus();
    type(el, 'medi');
    const ul = document.getElementById(el.getAttribute('aria-controls')!)!;
    expect(el.getAttribute('aria-expanded')).toBe('true');
    expect(ul.hidden).toBe(false);
    const names = () => [...ul.querySelectorAll('[role=option] span')].map((x) => x.textContent);
    expect(names().slice(0, 2)).toEqual(['Meditite', 'Medicham']);
    expect(el.getAttribute('aria-activedescendant')).toBe(ul.children[0].id);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(el.getAttribute('aria-activedescendant')).toBe(ul.children[1].id);
    expect(ul.children[1].getAttribute('aria-selected')).toBe('true');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(el.value).toBe('Medicham');
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(ul.hidden).toBe(true);
    type(el, 'azumaril');
    expect(names()[0]).toBe('Azumarill');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ul.hidden).toBe(true);
    type(el, 'galar stun');
    expect(names()[0]).toBe('Stunfisk (Galarian)');
    (ul.children[0] as HTMLElement).click();
    await settle();
    expect(el.value).toBe('Stunfisk (Galarian)');
    expect($$('.card h3')[1].textContent).toBe('Stunfisk (Galarian)');
    type(el, 'Medicham');
    el.blur();
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect(ul.hidden).toBe(true);
  });
  it('removes a species', async () => {
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
  });
  it('adds and removes a league', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="little"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(2);
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(1);
  });
  it('adds a second spread for a league that already has one, and duplicates a spread', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="great"]').click();
    await settle();
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great #1 League spread', 'Great #2 League spread']);
    type($('select[data-t="0"][data-r="1"][data-k="rankBy"]'), 'bulk');
    await settle();
    $<HTMLButtonElement>('[data-duprule="0-0"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(3);
    expect($$<HTMLSelectElement>('select[data-k="rankBy"]').map((x) => x.value)).toEqual(['product', 'product', 'bulk']);
    recheck();
    $<HTMLButtonElement>('[data-delrule="0-2"]').click();
    await settle();
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great League spread']);
  });
  it('switches a rule to custom stat limits with a range hint, and warns when nothing qualifies', async () => {
    type($('select[data-t="0"][data-r="0"][data-k="mode"]'), 'stats');
    await settle();
    expect($('[data-range="0-0"]').textContent).toMatch(/^Possible at level 50/);
    type($('input[data-t="0"][data-r="0"][data-k="defMin"]'), '9999');
    await settle();
    expect($('#result').textContent).toMatch(/no IV combination meets these requirements/);
    type($('input[data-t="0"][data-r="0"][data-k="defMin"]'), '');
    type($('select[data-t="0"][data-r="0"][data-k="mode"]'), 'top');
    await settle();
  });
  it('a minimum CP still keeps the top N and verifies', async () => {
    const count = () => Number($('[data-ksum="0"]').textContent!.match(/: ([\d,]+) of/)![1].replace(',', ''));
    const before = count();
    type($('input[data-t="0"][data-r="0"][data-k="cpMin"]'), '1495');
    await settle();
    expect(count()).toBeGreaterThanOrEqual(100);
    recheck();
    type($('input[data-t="0"][data-r="0"][data-k="cpMin"]'), '');
    await settle();
    expect(count()).toBe(before);
  });
  it('explains how to read the paste test', () => {
    expect($('.canary').textContent).toMatch(/All your Pokémon show up/);
    expect($('.canary').textContent).toMatch(/,cp99999,hp10-/);
  });
  it('family toggle limits the scope to one Pokedex number', async () => {
    tick($('[data-k="family"]'), false);
    await settle();
    expect(pieces()[0].startsWith('184&')).toBe(true);
    tick($('[data-k="family"]'), true);
    await settle();
    expect(pieces()[0].startsWith('183,184,298&')).toBe(true);
  });
  it('Best Buddy toggle updates the label level when max level changes', async () => {
    type($('select[data-t="0"][data-r="0"][data-k="maxLevel"]'), '40');
    await settle();
    expect($('.rule label.check').textContent).toMatch(/level 41/);
    type($('select[data-t="0"][data-r="0"][data-k="maxLevel"]'), '50');
    await settle();
  });
});

describe('IV tools', () => {
  it('lists matching IVs when opened', async () => {
    const d = $<HTMLDetailsElement>('[data-klist="0"]').closest('details')!;
    d.open = true;
    d.dispatchEvent(new Event('toggle'));
    expect($$('[data-klist="0"] tbody tr').length).toBeGreaterThan(50);
    expect($('[data-klist="0"]').textContent).toMatch(/Great top 100/);
  });
  it('shows the level each IV reaches its CP at, marking those that need a best buddy', () => {
    expect($$('[data-klist="0"] thead th').map((t) => t.textContent)).toContain('Level');
    const levels = $$('[data-klist="0"] tbody tr').map((tr) => tr.lastElementChild!.textContent!);
    for (const l of levels) {
      const v = parseFloat(l);
      expect(v).toBeGreaterThanOrEqual(1);
      if (l.includes('best buddy')) expect(v).toBe(51); else expect(v).toBeLessThanOrEqual(50);
    }
    expect($('[data-klist="0"]').textContent).toMatch(/up to level 50, or 51 as a best buddy/);
  });
  it('checks a single IV', async () => {
    const box = (j: number) => $<HTMLInputElement>(`[data-iv="0-${j}"]`);
    type(box(0), '15'); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Enter three IVs/);
    type(box(1), '15'); type(box(2), '15'); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Keeper \(.*Hundo.*\)\. The strings never select it\./);
    expect($('[data-ivout="0"]').textContent).toMatch(/Great: rank [\d,]+ of 4,096, CP [\d,]+ at level/);
    type(box(0), '9'); type(box(1), '3'); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Not a keeper/);
    // A non-keeper also says what the strings do with it.
    const said = (iv: string[]) => { iv.forEach((v, j) => type(box(j), v)); };
    const seen = new Set<string>();
    for (const iv of [['0', '0', '1'], ['9', '3', '15'], ['0', '15', '15'], ['1', '15', '15'], ['2', '14', '15'], ['3', '15', '14']]) {
      said(iv); await flush(); await flush();
      const t = $('[data-ivout="0"]').textContent!;
      if (/^Keeper/.test(t)) continue;
      const m = /Not a keeper under these rules\. (The strings select it for transfer\.|The strings don't select it, so it stays for you to check by hand\.|The strings select it for transfer at levels [\d ,toand]+\. At levels [\d ,toand]+ it stays for you to check by hand\.)/.exec(t);
      expect(m, t).not.toBeNull();
      seen.add(m![1].slice(0, 22));
    }
    expect(seen.size).toBeGreaterThan(1);
    type(box(0), '9'); type(box(1), '3'); type(box(2), '15'); await flush(); await flush();
    type(box(2), '16'); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/whole number from 0 to 15/);
  });
});

describe('reset to defaults', () => {
  it('resets every setting, offers Undo, and Undo brings them back', async () => {
    type($('input[data-k="topN"]'), '33');
    tick($('[data-guard="!shiny"]'), false);
    $<HTMLButtonElement>('#add').click();
    await settle();
    const before = location.search;
    $<HTMLButtonElement>('#reset').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
    expect($<HTMLInputElement>('input[data-k="topN"]').value).toBe('100');
    expect($<HTMLInputElement>('[data-guard="!shiny"]').checked).toBe(true);
    expect($('#toast').hidden).toBe(false);
    expect($('#toast').textContent).toMatch(/This setup was reset to defaults/);
    expect(document.activeElement?.id).toBe('undo');
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect(location.search).toBe(before);
    expect($$('.card')).toHaveLength(2);
    expect($<HTMLInputElement>('input[data-k="topN"]').value).toBe('33');
    expect($('#toast').hidden).toBe(true);
  });
  it('drops the Undo offer after the next change', async () => {
    $<HTMLButtonElement>('#reset').click();
    await settle();
    expect($('#toast').hidden).toBe(false);
    tick($('#o-nundo'), false);
    await settle();
    expect($('#toast').hidden).toBe(true);
  });
  it('offers Undo after removing a species or a spread', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    type($$<HTMLInputElement>('[data-k="speciesName"]')[1], 'Medicham');
    await settle();
    expect($('.card header [data-del]')).toBeNull(); // Remove is no longer next to the name
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
    expect($('#toast').textContent).toMatch(/Removed Medicham\./);
    expect(document.activeElement?.id).toBe('undo');
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Azumarill', 'Medicham']);
    $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click();
    await settle();
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($('#toast').textContent).toMatch(/Removed the Ultra League spread\./);
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect($$('.rule')).toHaveLength(3);
  }, 90_000);
  it('lets the Undo note be dismissed, and closes it after 10 seconds', async () => {
    const removeAndRestore = async (dismiss: () => void) => {
      $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click();
      await settle();
      const n = $$('.rule').length;
      const dels = $$<HTMLButtonElement>('[data-delrule^="0-"]');
      dels[dels.length - 1].click();
      await settle();
      expect($('#toast').hidden).toBe(false);
      dismiss();
      expect($('#toast').hidden).toBe(true);
      expect(document.activeElement?.id).toBe('app'); // focus isn't lost to the page body
      expect($$('.rule')).toHaveLength(n - 1); // dismissing keeps the removal
    };
    await removeAndRestore(() => $<HTMLButtonElement>('#undo-close').click());
    await removeAndRestore(() => $('#undo').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await removeAndRestore(() => { vi.advanceTimersByTime(9_000); expect($('#toast').hidden).toBe(false); vi.advanceTimersByTime(1_001); });
    } finally { vi.useRealTimers(); }
    await settle();
  }, 120_000);
});
