// @vitest-environment jsdom
/** More of the page for all species: what its notes, its IV check and the setups beside it say in the cases all-species.test.ts doesn't
 * reach. The strings are made up here too, and each test can say what they hold. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allPart, decodeState, encodeState, example, migrate, rule, type State, type Target } from '../../src/app/state';
import { addSetups, serialize, type Incoming } from '../../src/app/setups';
import { RANKINGS } from '../../src/data/rankings';
import { ivIndex } from '../../src/engine/stats';
import { byId, ruleKeepers } from '../../src/app/plan';
import type { Want } from '../../src/app/all/wants';
import type { IV } from '../../src/engine/types';
import { $, $$, flush, pieces, reopen, settle, tick, type, until } from './setup';

/** What the made-up strings hold: how many pastes, the numbers there was no room for, and the IVs kept of every species. */
const made = vi.hoisted(() => ({ pastes: 2, out: [] as number[], keep: [] as number[], iv: '0*', fail: '', wrong: [] as string[] }));
vi.mock('../../src/app/all/solve', async (real) => {
  const it = await real<typeof import('../../src/app/all/solve')>(), { asksOf } = await import('../../src/app/all/wants');
  return { ...it, solveAll: vi.fn(async (st, data, t) => {
    if (made.fail) throw new Error(made.fail);
    const asks = asksOf(st, data), dexes = asks.dexes.filter((d) => !made.out.includes(d)), size = Math.ceil(dexes.length / made.pastes);
    const piece = (d: number[]) => { const core = [d.join(), made.iv].join('&'); return { dexes: d, core, text: [core, ...t.extraTerms, ...t.guards, ...t.own].join('&'), note: '' }; };
    const keep = new Uint8Array(4096);
    made.keep.forEach((i) => { keep[i] = 1; });
    return { pieces: Array.from({ length: made.pastes }, (_, k) => piece(dexes.slice(k * size, (k + 1) * size))), out: made.out, wrong: made.wrong, needs: asks.dexes.map((dex) => ({ dex, keep, stars: asks.stars.get(dex), weight: 1 })) };
  }), // worked out by solveAll() otherwise
  keptFor: (w: Want) => { const keep = new Uint8Array(4096); w.rules.forEach((r) => ruleKeepers(byId.get(w.id)!, r).forEach((iv) => { keep[ivIndex(iv)] = 1; })); return keep; } };
});

const DAY = 86_400_000;
const text = (s = '#result') => $(s).textContent!.replace(/\s+/g, ' ');
const click = async (s: string) => { $(s).click(); await settle(); };
const now = (): State => decodeState(location.hash.slice(3));
const t = (species: string, more: Partial<Target> = {}): Target => ({ species, family: true, rules: [rule('great')], ...more });
const allSetup = (more: Partial<State> = {}): State => migrate({ ...example(), targets: [], catchDays: 30, all: allPart(), ...more });
const open = async (st: State) => { await reopen(`#s=${encodeState(st)}`); await until(() => document.querySelector('#pvp-h')); await settle(); };
const openCard = async (i: number) => { if ($(`[data-toggle="${i}"]`).getAttribute('aria-expanded') !== 'true') await click(`[data-toggle="${i}"]`); };
const look = async (name: string, ...iv: number[]) => { type($<HTMLInputElement>('#look-sp'), name); await flush(); iv.forEach((v, k) => type($<HTMLInputElement>(`[data-look-iv="${k}"]`), String(v))); await flush(); };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); Object.assign(made, { pastes: 2, out: [], keep: [], iv: '0*', fail: '', wrong: [] }); });

describe('an exception that keeps none', () => {
  const note = async (species: string, more: Partial<Target> = {}) => { await open(allSetup({ targets: [t(species, { how: 'none', rules: [], ...more })] })); await openCard(0); return text('.exc'); };
  it('says who some are still kept for: others that evolve from the same one', async () => {
    const said = await note('sylveon');
    const names = /Some of its line are still kept for (.*?)\. Hundos/.exec(said)![1];
    expect(names).toContain('Umbreon');
    expect(names).not.toContain('Sylveon');
    expect(names).not.toContain('Azumarill'); // kept, but not one of these
    expect(names).toMatch(/^([A-Z][a-z]+( \(.*?\))?(, | and )){3}\d+ more$/); // a list that is cut short says so
    expect(await note('eevee')).toMatch(/Some of them are still kept for /);
  });
  it('says nothing of it where nothing else shares them', async () => {
    expect(await note('sylveon', { family: false })).not.toContain('still kept for');
    expect(await note('lanturn')).not.toMatch(/still kept for/);
  });
});

describe('the cards of exceptions', () => {
  it('lead from a second one for a species to its first, and say that the species is ranked as it is', async () => {
    await open(allSetup({ targets: [t('swampert'), t('azumarill'), t('azumarill', { rules: [rule('ultra')] })] }));
    await openCard(1);
    expect($('.twin')).toBeNull();
    await openCard(2);
    expect($('.twin [data-goto]').dataset.goto).toBe('1');
    await openCard(0); // with others open, each keeps its own line of what the rules above still do
    expect($$('.exc').map((x) => /By the rules above/.test(x.textContent!))).toEqual([true, expect.any(Boolean), expect.any(Boolean)]);
  });
  it('keep the note under the species box when the page is drawn again', async () => {
    await open(allSetup({ targets: [t('azumarill'), t('medicham')] }));
    await openCard(1);
    type($<HTMLInputElement>('#sp-1'), 'zzzz');
    await settle();
    expect(text('#shint-1')).toContain('Nothing matches "zzzz"');
    await openCard(0);
    expect(text('#shint-0')).toBe('');
    expect(text('#shint-1')).toContain('Nothing matches "zzzz"');
  });
  it('say that either of two rules for one league will do, and go back to their own rules and the general choice for 3 stars', async () => {
    await open(allSetup({ targets: [t('azumarill', { stars: false }), t('medicham', { rules: [rule('great'), { ...rule('great'), rankBy: 'bulk' }] })] }));
    await openCard(0);
    await openCard(1);
    expect($$('.exc').map((x) => x.textContent!.includes('A Pokémon that meets either rule for a league stays.'))).toEqual([false, true]);
    type($<HTMLSelectElement>('[data-ex-stars="0"]'), 'true');
    await settle();
    expect(now().targets[0].stars).toBe(true);
    type($<HTMLSelectElement>('[data-ex-stars="0"]'), '');
    await settle();
    expect(now().targets[0].stars).toBeUndefined();
    expect($<HTMLSelectElement>('[data-ex-stars="0"]').value).toBe('');
    await click('[data-ex-how="0|none"]');
    expect(now().targets[0].how).toBe('none');
    await click('[data-ex-how="0|rules"]');
    expect(now().targets[0].how).toBeUndefined();
    expect($('[data-ex-how="0|rules"]').getAttribute('aria-pressed')).toBe('true');
  });
  it('open alone when made from a species looked up, with a rule for each league it is kept for', async () => {
    await open(allSetup({ targets: [t('azumarill')] }));
    await openCard(0);
    await look('Swampert');
    await click('#look [data-look-add]');
    const rules = now().targets[1].rules;
    expect(rules.length).toBeGreaterThan(1);
    for (const r of rules) expect(text('#look-out')).toContain('your exception');
    expect(rules.every((r) => +r.topN >= 1)).toBe(true);
    expect($$('[data-toggle]').map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(text('#look [data-look-add]')).toBe('Edit the exception for Swampert');
    await openCard(0);
    await click('#look [data-look-add]'); // the same one again, not a second
    expect(now().targets).toHaveLength(2);
    expect($$('[data-toggle]').map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
  });
});

describe('Legendary ones and the like that an exception sorts all the same', () => {
  const LEGENDS = ['mewtwo', 'lugia', 'kyogre', 'groudon', 'dialga_origin', 'giratina_origin'];
  it('are named, four at most and then how many more, whatever else is on the list', async () => {
    await open(allSetup({ targets: LEGENDS.slice(0, 4).map((x) => t(x)) }));
    expect(text('#sorted-anyway')).toBe('Sorted all the same, by your exceptions: Mewtwo, Lugia, Groudon and Kyogre.'.replace('Groudon and Kyogre', /Groudon and Kyogre|Kyogre and Groudon/.exec(text('#sorted-anyway'))![0]));
    await open(allSetup({ targets: [t('registeel', { how: 'leave' }), ...LEGENDS.map((x) => t(x))] })); // one left alone changes nothing for the others
    expect(text('#sorted-anyway')).toMatch(/by your exceptions: (\w+, ){2}\w+ and 3 more\.$/);
    expect(text('#sorted-anyway')).not.toContain('Registeel');
  });
  it('each by its own kind', async () => {
    await open(allSetup({ targets: [t('pheromosa'), t('darkrai')] }));
    await openCard(0);
    await openCard(1);
    expect(text('.exc[data-i="0"] .warn')).toMatch(/^Ultra Beasts are left alone, but not with an exception like this/);
    expect(text('.exc[data-i="1"] .warn')).toMatch(/^Mythical Pokémon are left alone/);
    expect(text('#before')).toMatch(/Legendary, Mythical \(not Darkrai\), Ultra Beasts \(not Pheromosa\)/);
  });
});

describe('the 3-star ones for raids', () => {
  it('are listed by name for each length of the list, and not where there is no list', async () => {
    await open(allSetup({ all: { ...allPart(), raid: '5' } }));
    const count = () => +/Which (\d+) species/.exec(text('#raid-list summary'))![1];
    const five = count();
    expect(text('#raid-list p').split(/, and their earlier evolutions/)[0].split(/, | and /)).toHaveLength(five);
    type($<HTMLSelectElement>('#all-raid'), '10');
    await settle();
    expect(count()).toBeGreaterThan(five);
    expect($$<HTMLOptionElement>('#all-raid option').map((o) => o.value)).toEqual(['none', '5', '10', '15', 'all']);
    for (const v of ['all', 'none']) {
      type($<HTMLSelectElement>('#all-raid'), v);
      await settle();
      expect($('#raid-list')).toBeNull();
    }
  });
});

describe('how far back to go', () => {
  const after = async (days: number, catchDays = 30) => {
    await open(allSetup({ catchDays }));
    if (!localStorage.getItem('ivsieve-copied')) { $('.piece .copy').click(); await flush(); }
    const all = JSON.parse(localStorage.getItem('ivsieve-copied')!);
    for (const k in all) all[k].at = Date.now() - days * DAY;
    localStorage.setItem('ivsieve-copied', JSON.stringify(all));
    await reopen(location.hash);
    await settle();
    return document.querySelector('.since')?.textContent ?? '';
  };
  it('always reaches past the last copy, and is only said when that helps', async () => {
    expect(await after(0.9)).toBe('');
    expect(await after(1.2)).toBe('You last copied these strings a day ago. Use 2 days to cover everything since.');
    expect(await after(1.7)).toContain('a day ago. Use 3 days');
    expect(await after(2.2)).toContain('2 days ago. Use 3 days');
    expect(await after(3001)).toBe('');
  });
  it("doesn't say that the days cover it while the number there can't be used", async () => {
    await after(2.2, 3);
    expect(text('.since')).toContain('3 days covers everything since.');
    type($<HTMLInputElement>('#o-days'), 'abc');
    await settle();
    expect(text('.since')).not.toContain('covers everything');
  });
});

describe('what is said beside the strings', () => {
  it('fits one paste, and says which marks keep what was checked', async () => {
    made.pastes = 1;
    await open(allSetup({ targets: [t('azumarill'), { ...t(''), species: '' }], guardsOff: [...example().guardsOff, '!#'] }));
    expect(text('.facts')).toMatch(/1paste \d+species covered 1exception$|1paste.*1exception /);
    expect(text('#rest')).toContain('Once you have transferred what the paste found');
    expect(text('#rest')).toContain('as the paste, but no IVs, so it shows what it left.');
    expect(text('#rest')).toContain('Favorite the keepers, so this search and later strings skip them.');
    expect(text('#status')).toMatch(/^$|1 paste for/);
    expect(text('#bar')).toMatch(/1 paste · \d+/);
  });
  it('says the age, and whether Shadow Pokémon are among them', async () => {
    await open(allSetup({ catchDays: 1, guardsOff: [...example().guardsOff, '!shadow'] }));
    expect(text('#before')).toContain('Most of what you caught in the last 24 hours, of nearly every species, except your keepers.');
    expect(text('#before')).toContain('Shadow Pokémon too.');
    expect(text('#before .age')).toContain('Only Pokémon caught in the last 24 hours. Any age');
    await open(allSetup({ guardsOff: [...example().guardsOff, '!shadow'], guardsOn: ['shadow'] }));
    expect(text('#before')).toContain('Only Shadow Pokémon: Most of what you caught');
    expect(text('#before')).not.toContain('Shadow Pokémon too.');
    expect(text('#bar')).toMatch(/^.*Shadow only · 2 pastes/);
    await open(allSetup());
    expect(text('#before')).not.toMatch(/Only Shadow|Shadow Pokémon too/);
    expect(text('#bar')).not.toContain('Shadow only');
  });
  it('warns of rankings that are months old, and of species there was no room for', async () => {
    made.out = [184];
    const at = Date.parse(RANKINGS.date), clock = vi.spyOn(Date, 'now').mockReturnValue(at + 60 * DAY);
    try {
      await open(allSetup());
      expect(text()).not.toContain('These rankings are from');
      expect(text()).toContain('Left alone, as there is no room in a paste for all they keep: Azumarill.');
      clock.mockReturnValue(at + 80 * DAY);
      await open(allSetup());
      expect(text()).toContain("Species that got better since may not be kept. Reload the page for newer ones.");
    } finally { clock.mockRestore(); }
  });
  it("adds the player's own terms to the search for what stayed", async () => {
    await open(allSetup({ extraGuards: '!kanto&!cp10-' }));
    const write = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    $('#rest [data-xcopy]').click();
    await flush();
    const terms = (write.mock.calls.at(-1)![0] as string).split('&');
    expect(terms).toEqual(expect.arrayContaining(['!kanto', '!cp10-']));
    expect(terms.filter((x) => /^!\d+,.*mega0/.test(x))).toEqual([]); // the made-up strings have none
  });
  it('says so where the settings keep everything', async () => {
    made.pastes = 0;
    await open(allSetup());
    expect(text()).toContain('Nothing to transfer. These settings keep every Pokémon they cover, so there is no string to paste.');
    expect(pieces()).toEqual([]);
  });
});

it('shows no strings, and says so, when making them fails', async () => {
  await open(allSetup());
  expect(pieces()).toHaveLength(2);
  made.fail = 'out of memory';
  await click('[data-all-league=great]');
  expect(pieces()).toEqual([]);
  expect(text()).not.toBe('');
  expect($('#result').classList.contains('busy')).toBe(false);
  made.fail = '';
  await click('[data-all-league=great]');
  expect(pieces()).toHaveLength(2);
});

describe('the IV check', () => {
  const says = () => text('#look-says');
  it('says what an IV is kept for, or that it can go, and whether the strings leave it', async () => {
    made.keep = [ivIndex([15, 15, 15] as IV), ivIndex([0, 15, 15] as IV)];
    await open(allSetup());
    await look('Marill', 0, 15, 15);
    expect(says()).toBe('✓ 0/15/15 is a keeper for PvP, as Azumarill.');
    await look('Marill', 15, 15, 15);
    expect(says()).toBe('✓ 15/15/15 is a keeper, by what you chose under What to keep.');
    await look('Marill', 1, 2, 3);
    expect(says()).toBe("1/2/3 isn't a keeper: these strings select it, unless something protects it.");
    await look('Marill', 15, 1, 15); // 2 stars, which the made-up strings leave
    expect(says()).toBe("15/1/15 isn't a keeper, but looks like one to a search, so the strings leave it. You can transfer it, unless you like it for another reason.");
    await look('Marill', 15, 1, 16);
    expect(says()).toBe('Enter three IVs from 0 to 15.');
  });
  it('knows the 3-star ones kept for raids', async () => {
    await open(allSetup({ all: { ...allPart(), leagues: [] } }));
    await look('Machop', 14, 15, 14);
    expect(says()).toBe('✓ 14/15/14 is a keeper for raids: it has 3 stars.');
    expect(text('#look-out')).toMatch(/3-star ones are kept for raids\. It is in paste 1 of 2\./);
    await look('Gible');
    expect(text('#look-out')).toContain('It is in paste 2 of 2.'.replace('2 of 2', /paste (\d of 2)/.exec(text('#look-out'))![1]));
    tick($<HTMLInputElement>('#all-raid-attack'), true);
    await settle();
    await look('Machop', 14, 15, 14);
    expect(says()).toMatch(/^14\/15\/14 isn't a keeper/);
    await look('Machop', 15, 15, 13);
    expect(says()).toBe('✓ 15/15/13 is a keeper for raids: it has 3 stars and 15 Attack.');
    expect(text('#look-out')).toContain('3-star ones with 15 Attack are kept for raids.');
    await look('Marill', 15, 15, 13);
    expect(says()).not.toContain('for raids');
  });
  it('keeps the IVs typed while the same species is chosen again, and no longer', async () => {
    await open(allSetup());
    await look('Marill', 1, 2, 3);
    await look('marill');
    expect(says()).toMatch(/^1\/2\/3 /);
    await look('Medicham');
    expect(says()).toBe('Enter three IVs from 0 to 15.');
  });
  it('tells one too weak for these leagues from one the game never lets go', async () => {
    await open(allSetup({ all: { ...allPart(), leagues: ['master'], megas: false, sort: ['mythical'] } }));
    await look('Medicham');
    expect(text('#look-out')).toContain("No Medicham is kept for PvP: it doesn't do well enough in the leagues you play.");
    await look('Mew');
    expect(text('#look-out')).toContain('Mew is left alone: the game never lets you transfer it.');
  });
  it('lists the species itself first, then what it can become', async () => {
    await open(allSetup({ targets: [t('marill')] }));
    await look('Marill');
    const lines = $$('#look-out li').map((x) => x.textContent!);
    expect(lines[0]).toMatch(/^your exception: Great/);
    expect(lines[1]).toMatch(/^As Azumarill: Great League: best 100/);
  });
  it('says why one is left alone, each for its own reason', async () => {
    made.out = [202];
    await open(allSetup({ targets: [t('azumarill', { how: 'leave', rules: [] })] }));
    for (const [name, why] of [['Marill', 'your exception says so'], ['Mewtwo', 'Legendary Pokémon are never sorted'], ['Mew', 'Mythical Pokémon are never sorted'], ['Pheromosa', 'Ultra Beasts are never sorted'], ['Wobbuffet', 'there is no room in a paste for all it keeps']]) {
      await look(name);
      expect(text('#look-out'), name).toContain(`${name} is left alone: ${why}`);
    }
  });
});

describe('the numbers and the choices', () => {
  it('"Your own numbers" opens them, filled in with those in use', async () => {
    await open(allSetup({ all: { ...allPart(), amount: 'fewer' } }));
    expect($<HTMLDetailsElement>('#all-own').open).toBe(false);
    type($<HTMLSelectElement>('#all-amount'), 'own');
    await settle();
    expect(now().all).toMatchObject({ amount: 'own', own: { top: '50' } });
    expect($<HTMLDetailsElement>('#all-own').open).toBe(true);
    type($<HTMLInputElement>('[data-all-own=top]'), '61');
    await settle();
    type($<HTMLSelectElement>('#all-amount'), 'own'); // chosen again: what was typed stays
    await settle();
    expect(now().all!.own.top).toBe('61');
  });
  it('a number that a link brings and that is wrong is shown, marked', async () => {
    await open(allSetup({ all: { ...allPart(), amount: 'own', own: { ...allPart().own, top: 'x' } } }));
    expect($<HTMLDetailsElement>('#all-own').open).toBe(true);
    expect($('[data-all-own=top]').getAttribute('aria-invalid')).toBe('true');
    expect($$('[data-all-own][aria-invalid=true]')).toHaveLength(1);
  });
  it('"I don\'t play PvP" tapped again says how to go back, and changes nothing', async () => {
    await open(allSetup({ all: { ...allPart(), leagues: [], cups: [] } }));
    await click('#no-pvp');
    expect(text('body')).toContain('Nothing is kept for PvP. Tap a league to keep its best again.');
    expect(now().all!.leagues).toEqual([]);
    expect($('#undo')?.closest('[hidden]')).not.toBeNull();
  });
  it('limited cups and leagues add to those on already, and a league comes back in its place', async () => {
    await open(allSetup());
    const two = RANKINGS.cups.slice(0, 2).map((c) => c.id);
    for (const id of two) { tick($<HTMLInputElement>(`[data-all-cup="${id}"]`), true); await settle(); }
    expect([...now().all!.cups].sort()).toEqual([...two].sort());
    await click('[data-all-league=great]');
    expect(now().all!.leagues).toEqual(['ultra', 'master']);
    await click('[data-all-league=great]');
    expect(now().all!.leagues).toEqual(['great', 'ultra', 'master']);
    expect(text('#all-says')).toContain('each league');
  });
  it('the number of pastes', async () => {
    await open(allSetup());
    const [usual, fewer] = $$<HTMLOptionElement>('#all-pastes option').map((o) => parseInt(o.textContent!));
    expect(usual).toBeGreaterThan(fewer);
    type($<HTMLSelectElement>('#all-pastes'), 'fewer');
    await settle();
    expect(now().all!.pastes).toBe('fewer');
    expect($$<HTMLOptionElement>('#all-pastes option').map((o) => parseInt(o.textContent!))).toEqual([usual, fewer]); // the same two to choose from
    type($<HTMLSelectElement>('#all-pastes'), 'usual');
    await settle();
    expect(now().all!.pastes).toBe('usual');
  });
  it('a name still being typed with the keyboard for Japanese or Chinese is left alone until it is done', async () => {
    await open(allSetup());
    await look('Medicham');
    const box = $<HTMLInputElement>('#look-sp'), was = text('#look-out'), offered = $$('#look-l li').length;
    box.value = 'まり';
    box.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    await flush();
    expect(text('#look-out')).toBe(was);
    expect($$('#look-l li')).toHaveLength(0); // what was offered was for the name before
    box.value = 'Mari';
    box.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await flush();
    expect($$('#look-l li').length).toBeGreaterThan(0);
  });
});

describe('setups for picked species beside it', () => {
  /** Setups for picked species, and one for all species, which is open. */
  const beside = async (mine: Partial<State>, ...others: Incoming[]) => {
    const all = { name: 'All', state: allSetup(mine) }, store = addSetups(null, [...others, all], (id) => id).store!;
    store.current = store.setups.find((x) => x.name === 'All')!.id;
    localStorage.setItem('ivsieve-setups', serialize(store));
    await reopen();
    await until(() => document.querySelector('#pvp-h'));
    await settle();
  };
  const other = (name: string, targets: Target[], more: Partial<State> = {}): Incoming => ({ name, state: migrate({ ...example(), targets, ...more }) });
  const bulk = (topN: string) => ({ ...rule('great'), rankBy: 'bulk' as const, topN });
  const warned = () => document.querySelector('#protect-too')?.closest('.note-ask')?.textContent ?? '';
  const keepAll = () => { made.keep = Array.from({ length: 4096 }, (_, i) => i); };

  it('are only warned of where these strings take what they keep', async () => {
    keepAll();
    await beside({}, other('GL', [t('azumarill')]));
    expect(warned()).toBe('');
    made.keep = [];
    await beside({}, other('GL', [t('azumarill')]));
    expect(warned()).toContain('“GL” (Azumarill)');
    await beside({}, other('Legends', [t('mewtwo')])); // never sorted here
    expect(warned()).toBe('');
  });
  it('are no matter where one sorts only Shadow Pokémon and the other none', async () => {
    const shadow = { guardsOff: [...example().guardsOff, '!shadow'], guardsOn: ['shadow'] };
    await beside({}, other('Shadows', [t('azumarill')], shadow), other('GL', [t('medicham')]));
    expect(warned()).toContain('“GL”');
    expect(warned()).not.toContain('Shadows');
    await beside(shadow, other('Shadows', [t('azumarill')], shadow), other('GL', [t('medicham')]));
    expect(warned()).toContain('“Shadows”');
    expect(warned()).not.toContain('GL');
  });
  it('bring each rule once, beside the general one for its league, and to the card that is here', async () => {
    await beside({ targets: [t('medicham', { rules: [rule('ultra')] })] },
      other('One', [t('azumarill', { rules: [bulk('30')] }), t('medicham', { rules: [bulk('40')] })]), other('Two', [t('azumarill', { rules: [bulk('50')] })]));
    await click('#protect-too');
    const has = now().targets.map((x) => [x.species, ...x.rules.map((r) => `${r.league} ${r.rankBy} ${r.topN}`)]);
    expect(has).toEqual([['medicham', 'ultra product 100', 'great product 100', 'great bulk 40'], ['azumarill', 'great product 100', 'great bulk 30', 'great bulk 50']]);
    expect(now()).toMatchObject({ keepHundo: true, keepNundo: true });
    await click('#undo');
    expect(now().targets).toHaveLength(1);
  });
  it('turn on what they keep and this one does not, and bring no rule that changes nothing', async () => {
    keepAll();
    made.keep = made.keep.filter((i) => i !== ivIndex([15, 15, 15] as IV));
    await beside({ keepHundo: false }, other('GL', [t('azumarill')]));
    expect(warned()).toContain('To protect them too, turn on Hundos for every species here.');
    await click('#protect-too');
    expect(now()).toMatchObject({ keepHundo: true, targets: [] });
  });
  it('bring the general rule for a league only where they would replace it, and only for that league', async () => {
    await beside({ targets: [t('azumarill', { rules: [{ ...rule('great'), topN: '50' }] })] }, other('One', [t('azumarill', { rules: [bulk('30')] }), t('swampert', { rules: [bulk('40')] }), t('medicham', { rules: [{ ...rule('great'), topN: '20' }] })]));
    await click('#protect-too');
    const has = now().targets.map((x) => [x.species, ...x.rules.map((r) => `${r.league} ${r.rankBy} ${r.topN}`)]);
    expect(has[0]).toEqual(['azumarill', 'great product 50', 'great bulk 30']); // the exception there had replaced it already
    expect(has.find(([id]) => id === 'swampert')!.filter((x) => x.startsWith('ultra'))).toEqual([]);
    expect(has.find(([id]) => id === 'medicham')).toEqual(['medicham', 'great product 100', 'great product 20']);
  });
  it('are not warned of for 3-star ones that are kept for raids, and only turn on what is not kept anyway', async () => {
    keepAll();
    made.keep = made.keep.filter((i) => i !== ivIndex([15, 15, 14] as IV)); // 3 stars, and among the best for Master League
    const best = { rules: [rule('master')] };
    await beside({}, other('Raids', [t('machamp', best)]));
    expect(warned()).toBe('');
    await beside({ all: { ...allPart(), raid: 'none' } }, other('Raids', [t('machamp', best)]));
    expect(warned()).toContain('“Raids” (Machamp)');
    keepAll();
    made.keep = made.keep.filter((i) => i !== ivIndex([15, 15, 15] as IV));
    await beside({ keepHundo: false, keepNundo: false, keepFunctional: false }, other('GL', [t('azumarill')]));
    expect(warned()).toContain('To protect them too, turn on Hundos for every species here.');
  });
  it("are not offered over the player's own “Keep none”", async () => {
    await beside({ targets: [t('azumarill', { how: 'none', rules: [] })] }, other('GL', [t('azumarill')]));
    expect(text()).toContain('“GL” (Azumarill)');
    expect($('#protect-too')).toBeNull();
  });
});

it('shows no strings that fail the last check, and asks for a report', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    made.wrong = ['#184: 0/15/15 would be selected'];
    await open(allSetup());
    expect(pieces()).toEqual([]);
    expect($('[data-copy]')).toBeNull();
    expect(text()).toContain("IV Sieve couldn't build strings for these settings that pass its safety check, so none are shown.");
    expect(decodeURIComponent($<HTMLAnchorElement>('#result a').href)).toContain('#184: 0/15/15');
    expect(text('#bar')).toContain("No strings: they didn't pass the safety check.");
  } finally { log.mockRestore(); }
});

describe('what stays, for all species', () => {
  it('is said once beside the strings, and in full below them', async () => {
    await open(allSetup({ extraGuards: '!hatched&!old' }));
    expect(text('#before')).toBe('What these can transfer Most of what you caught in the last 30 days, of nearly every species, except your keepers. Expect hundreds of Pokémon at once: scroll through them before you transfer. Only Pokémon caught in the last 30 days. Any age '
      + 'Always kept: 3-star raid attackers, Legendary, Mythical, Ultra Beasts, shiny, shadow, costume, Dynamax and 18 more. Not kept: traded and near the Great or Ultra League CP cap. Change what to keepYour own search terms (!hatched and !old) are added as you typed them, so check that they do what you want. ');
    const [stays, not] = $$('#result .keeps ul');
    expect([...stays.children].map((x) => x.textContent)).toEqual(['The PvP keepers of every species, by the rules and exceptions you set', 'Hundos, functional hundos and nundos', expect.stringMatching(/^The ones left to check/), 'Older catches',
      expect.stringMatching(/^Protected: 3-star raid attackers, Legendary, Mythical, Ultra Beasts, shiny, .* and ever Mega Evolved\.$/), expect.stringMatching(/^Catches that arrive with a Mega Level/), 'Anything your own search terms leave out (!hatched and !old).']);
    expect(not.textContent!.trim()).toBe('Unless you favorite or tag them, or turn it on under What to keep: traded, near the Great or Ultra League CP cap, old Pokémon and ones you like for other reasons.');
    expect($$('.how-steps li').map((x) => x.textContent)).toContain('Scroll through the results. Then long-press any result, tap Select All, then transfer.');
    expect($$('.how-steps li').some((x) => x.textContent!.startsWith('Legendary'))).toBe(false); // none of those is ever sorted
    expect(text('.steps')).toContain('check how it ends, look through the results, tap Select All, transfer.');
    expect(text('.review')).not.toContain('To see what stays instead');
    expect(text('#before')).not.toContain('None are kept for PvP');
  });
  it('has the step for Legendary ones where those are sorted, but not for Ultra Beasts alone', async () => {
    const step = () => $$('.how-steps li').some((x) => x.textContent!.startsWith('Legendary'));
    await open(allSetup({ all: { ...allPart(), sort: ['ultrabeast'] } }));
    expect(step()).toBe(false);
    await open(allSetup({ all: { ...allPart(), sort: ['legendary', 'ultrabeast'] } }));
    expect(step()).toBe(true);
  });
  it('protects what strings copied earlier did not, and says so for the setup', async () => {
    await open(allSetup({ guardsOff: [...example().guardsOff, '!shiny'] }));
    for (const b of $$('[data-copy]')) { b.click(); await flush(); }
    expect($('#changed-copy')).toBeNull();
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), true);
    await settle();
    expect(text('#changed-copy p')).toBe('You changed what these strings keep since you copied them. They now protect Pokémon that match: shiny. If you saved strings from this setup in the game, save these instead.');
  });
});

it('says so when strings were copied by older rankings, and not when they were by these', async () => {
  await open(allSetup());
  for (const b of $$('[data-copy]')) { b.click(); await flush(); }
  const link = location.hash, copied = JSON.parse(localStorage.getItem('ivsieve-copied')!);
  await reopen(link); await until(() => document.querySelector('#pvp-h')); await settle();
  expect($('#changed-copy')).toBeNull();
  for (const r of Object.values<{ ranks: string }>(copied)) { expect(r.ranks).toBe(RANKINGS.date); r.ranks = '2026-01-01'; }
  localStorage.setItem('ivsieve-copied', JSON.stringify(copied));
  await reopen(link); await until(() => document.querySelector('#pvp-h')); await settle();
  expect(text('#changed-copy p')).toBe('The rankings are newer than when you copied these strings, so other species or IVs may be kept now. If you saved strings from this setup in the game, save these instead.');
});

describe('looking a species up', () => {
  const list = (id: string) => $$(`#${id} [data-pick]`);
  it('takes a tap in the list, in either box, and says where the answer is', async () => {
    await open(allSetup());
    for (const [box, l] of [['#look-sp', 'look-l'], ['#rule-sp', 'rule-l']]) {
      $(box).focus();
      type($<HTMLInputElement>(box), 'azumar');
      await flush();
      expect(list(l)[0].textContent).toContain('Azumarill');
      list(l)[0].click();
      await flush();
      expect($<HTMLInputElement>(box).value).toBe('Azumarill');
      expect($(`#${l}`).hidden).toBe(true);
    }
    expect(text('#look-out')).toContain('Kept for PvP:');
    expect(text('#rule-out')).toContain('Kept for PvP:');
    expect(text('#announce')).toContain('What is kept for Azumarill is shown below the box.');
    expect(now().targets).toEqual([]); // looked up, not added
  });
  it('says what is wrong with what was typed, and nothing once it is right', async () => {
    await open(allSetup());
    const note = () => text('.ruled [data-shint]'), set = async (v: string) => { type($<HTMLInputElement>('#rule-sp'), v); await flush(); };
    await set('azumarill, medicham');
    expect(note()).toBe('One species at a time.');
    await set('zzqx');
    expect(note()).toMatch(/^Nothing matches "zzqx"\./);
    await set('q');
    await set('Azumarill');
    expect(note()).toBe('');
  });
  it('says there was no room for one only after the strings showed it', async () => {
    await open(allSetup());
    type($<HTMLInputElement>('#rule-sp'), 'Azumarill');
    await flush();
    expect(text('#rule-out')).toContain('Kept for PvP:');
    made.out = [184];
    await click('[data-all-league=ultra]');
    expect(text('#rule-out')).toContain('Azumarill is left alone: there is no room in a paste for all it keeps.');
    made.out = [];
    await click('[data-all-league=ultra]');
    expect(text('#rule-out')).toContain('Kept for PvP:');
  });
  it('is over once its exception is made there, and not when it is made beside the strings', async () => {
    await open(allSetup());
    type($<HTMLInputElement>('#rule-sp'), 'Azumarill');
    await flush();
    await click('#rule-out [data-look-add]');
    expect($<HTMLInputElement>('#rule-sp').value).toBe('');
    expect(document.activeElement!.id).toBe('card-h-0');
    type($<HTMLInputElement>('#rule-sp'), 'Medicham');
    await look('Lanturn');
    await click('#look-out [data-look-add]');
    expect($<HTMLInputElement>('#rule-sp').value).toBe('Medicham');
    expect(now().targets.map((x) => x.species)).toEqual(['azumarill', 'lanturn']);
  });
  it('names every exception that keeps none, and no other', async () => {
    await open(allSetup({ all: { ...allPart(), megas: false }, targets: [t('gallade', { how: 'none' }), t('gardevoir', { how: 'none' }), t('kirlia', { how: 'none' }), t('medicham', { how: 'none' })] }));
    await look('Ralts');
    expect(text('#look-out')).toMatch(/your exceptions for Gallade, Gardevoir and Kirlia say so\./);
    await look('Medicham');
    expect(text('#look-out')).toContain('No Medicham is kept for PvP: your exception for Medicham says so.');
  });
  it('offers to edit the exception that leaves it alone, not to make another', async () => {
    await open(allSetup({ targets: [t('azumarill', { how: 'leave' }), t('medicham')] }));
    type($<HTMLInputElement>('#rule-sp'), 'Marill');
    await flush();
    expect($$('#rule-out [data-look-add]').map((b) => b.textContent)).toEqual(['Edit the exception for Azumarill']);
  });
});

describe('the cards', () => {
  it('have the button to add one, which adds it at the end and is never full before the limit', async () => {
    await open(allSetup({ targets: [t('medicham')] }));
    expect([$('#add').textContent, $('#list-top').hidden, $('#add-full').hidden]).toEqual(['+ Add an exception', true, true]);
    await click('#add');
    expect(document.activeElement!.id).toBe('sp-1');
    expect($$('#targets > .card').map((x) => x.dataset.key === 'pvp')).toEqual([true, false, false]);
    expect($('#targets').lastElementChild!.id).toBe('ruled');
  });
  it('list cups that ended newest first, and the raid list by name', async () => {
    await open(allSetup());
    const ended = RANKINGS.cups.filter((c) => c.ended).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).map((c) => c.date);
    expect($$<HTMLInputElement>('#cups-ended [data-all-cup]').map((x) => RANKINGS.cups.find((c) => c.id === x.dataset.allCup)!.date)).toEqual(ended);
    const names = text('#raid-list .hint').split(', and their earlier')[0].split(/, | and /);
    expect(names.length).toBeGreaterThan(10);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
  it('forget what was typed in the searches when another setup is opened', async () => {
    const many = Array.from({ length: 8 }, (_, i) => t(['azumarill', 'medicham', 'lanturn', 'swampert', 'umbreon', 'vaporeon', 'jolteon', 'flareon'][i]));
    const s = addSetups(null, [{ name: 'One', state: allSetup({ targets: many }) }, { name: 'Two', state: allSetup({ targets: many, catchDays: 7 }) }], (id) => id).store!;
    s.current = s.setups[0].id;
    localStorage.setItem('ivsieve-setups', serialize(s));
    await reopen();
    await until(() => document.querySelector('#pvp-h'));
    await settle();
    type($<HTMLInputElement>('#ex-find'), 'med');
    type($<HTMLInputElement>('#rule-sp'), 'Azumarill');
    await flush();
    expect($$('.card.exc').filter((c) => !c.hidden)).toHaveLength(1);
    const box = $<HTMLSelectElement>('#setup-pick');
    box.value = s.setups[1].id;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect($<HTMLInputElement>('#ex-find').value).toBe('');
    expect($<HTMLInputElement>('#rule-sp').value).toBe('');
    expect($$('.card.exc').filter((c) => !c.hidden)).toHaveLength(8);
  });
});

it('sorts only setups for picked species into the warning about other setups', async () => {
  const s = addSetups(null, [{ name: 'One', state: allSetup() }, { name: 'Two', state: allSetup({ targets: [t('medicham')], catchDays: 7 }) }], (id) => id).store!;
  s.current = s.setups[0].id;
  localStorage.setItem('ivsieve-setups', serialize(s));
  await reopen();
  await until(() => document.querySelector('#pvp-h'));
  await settle();
  expect($('#clash')).toBeNull();
});
