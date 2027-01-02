// @vitest-environment jsdom
/** Setups for all species, on the page: the switch, the choices, exceptions, the questions first, and what is said beside the strings.
 * The strings themselves are made up here, so each step is quick: test/integration/all-species.test.ts checks real ones. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeState, encodeState, example, migrate, allPart, rule, type State } from '../../src/app/state';
import { dexInfo } from '../../src/data';
import { RANKINGS } from '../../src/data/rankings';
import { plain } from '../../src/engine/levels';
import { compile } from '../../src/engine/simulate';
import { $, $$, flush, pieces, reopen, settle, tick, type } from './setup';

vi.mock('../../src/app/all/solve', async (real) => {
  const it = await real<typeof import('../../src/app/all/solve')>(), { asksOf } = await import('../../src/app/all/wants');
  return { ...it, solveAll: vi.fn(async (st, data, t) => {
    const { dexes, stars } = asksOf(st, data), half = Math.ceil(dexes.length / 2);
    const piece = (d: number[]) => { const core = [d.join(), '0*', ...t.extraTerms, ...t.guards].join('&'); return { dexes: d, core, text: [core, ...t.own].join('&'), note: '' }; };
    return { pieces: [piece(dexes.slice(0, half)), piece(dexes.slice(half))], out: [], wrong: [], needs: dexes.map((dex) => ({ dex, keep: new Uint8Array(4096), stars: stars.get(dex), weight: 1 })) };
  }) };
});

const kind = async (v: 'all' | 'picked') => { const r = $<HTMLInputElement>(`input[name=kind][value=${v}]`); r.checked = true; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); await vi.waitFor(() => { if (!!document.querySelector('#pvp-h') !== (v === 'all')) throw new Error('not yet'); }, 5000); await settle(); };
const click = async (s: string) => { $(s).click(); await settle(); };
const now = (): State => decodeState(location.hash.slice(3));
const text = (s = '#result') => $(s).textContent!.replace(/\s+/g, ' ');
const allSetup = (more: Partial<State> = {}): State => migrate({ ...example(), targets: [], catchDays: 30, all: allPart(), ...more });
const open = async (st: State) => { await reopen(`#s=${encodeState(st)}`); await vi.waitFor(() => { if (!document.querySelector('#pvp-h')) throw new Error('not yet'); }, 5000); await settle(); };

beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await reopen(); });

describe('the switch', () => {
  it('opens a setup of its own for all species, and goes back to the one before as it was', async () => {
    type($<HTMLInputElement>('#sp-0'), 'Medicham'); // saved from then on
    await settle();
    const was = $<HTMLInputElement>('#sp-0').value;
    await kind('all');
    expect(text('.facts')).toMatch(/2pastes.*species covered 0exceptions/);
    expect(now()).toMatchObject({ catchDays: 30, targets: [], all: allPart() });
    expect($('#kind-hint').textContent).toBe('For clearing out recent catches of any species.');
    await click('#no-pvp');
    await kind('picked');
    expect($<HTMLInputElement>('#sp-0').value).toBe(was);
    expect(now().all).toBeUndefined();
    await kind('all');
    expect(now().all!.leagues).toEqual([]); // the same one, not a new one
    expect(JSON.parse(localStorage.getItem('ivsieve-setups')!).setups).toHaveLength(2);
  });
  it('shows what is open, also after a reload', async () => {
    await kind('all');
    await reopen(location.hash);
    await settle();
    expect($<HTMLInputElement>('input[name=kind][value=all]').checked).toBe(true);
    expect($('#pvp-h')).not.toBeNull();
  });
});

it('drops strings for all species that come in just after switching to picked species', async () => {
  await kind('all');
  const { show } = await import('../../src/app/results'), { shown } = await import('../../src/app/strings'), { state } = await import('../../src/app/session');
  const late = shown!, was = state.all;
  expect(late.all).toBeDefined();
  delete state.all;
  expect(() => show(late)).not.toThrow();
  state.all = was;
});

describe('other setups', () => {
  /** A setup for picked species, then one for all species beside it. */
  const beside = async (rules: object[]) => { await reopen(`#s=${encodeState(migrate({ ...example(), targets: [{ species: 'azumarill', family: true, rules: rules as never }] }))}`); await settle(); await kind('all'); };
  it('are protected too with one tap: their rules become an exception, beside the general one they would replace', async () => {
    await beside([{ ...rule('great'), rankBy: 'bulk', topN: '30' }]);
    expect(text('.note-ask')).toContain("also keeps some of these Pokémon, and these strings don't protect its keepers.");
    await click('#protect-too');
    expect(now().targets).toMatchObject([{ species: 'azumarill', rules: [{ league: 'great', rankBy: 'product', topN: '100' }, { league: 'great', rankBy: 'bulk', topN: '30' }] }]);
  });
  it("don't bring the general rule along when theirs keeps all of that", async () => {
    await beside([{ ...rule('great'), topN: '900' }]);
    await click('#protect-too');
    expect(now().targets[0].rules.map((r) => r.topN)).toEqual(['900']);
  });
});

describe('one long paste', () => {
  const as = async (ua: string, touch: number) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
    Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true });
    await open(allSetup());
  };
  afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'maxTouchPoints'); });
  it.each([['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, true], ['an iPad, which says it is a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, true],
    ['a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, false], ['Android', 'Mozilla/5.0 (Linux; Android 16; Pixel 9)', 5, false]])('is offered only where it can work: %s', async (_, ua, touch, offered) => {
    await as(ua, touch);
    expect(!!document.querySelector('#one-paste')).toBe(offered);
  });
  it('asks for more where many exceptions need it, and for nothing where no choice is long enough', async () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    await open(allSetup({ targets: Array.from({ length: 120 }, () => ({ species: 'azumarill', family: true, rules: [rule('great')] })) }));
    expect(text('#one-paste')).toContain('Choose 50,000 characters or more');
    type($<HTMLSelectElement>('#o-len'), '100000');
    await settle();
    expect(document.querySelector('#one-paste')).toBeNull();
  });
  it('is one tap away, and no longer offered once chosen', async () => {
    await as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5);
    expect(text('#one-paste')).toContain('Choose 30,000 characters or more');
    await click('#go-len');
    expect(document.activeElement).toBe($('#o-len'));
    type($<HTMLSelectElement>('#o-len'), '100000');
    await settle();
    expect(localStorage.getItem('ivsieve-max-len')).toBe('100000');
    expect($<HTMLSelectElement>('#o-len').value).toBe('100000');
    expect(text('.canary')).toContain('Copy 100,000-character test');
    expect(document.querySelector('#one-paste')).toBeNull();
    expect(document.querySelector('#all-pastes')).toBeNull(); // nothing to choose between
  });
});

describe('the leagues', () => {
  beforeEach(() => kind('all'));
  it('can be any one alone', async () => {
    for (const l of ['great', 'ultra', 'master'] as const) if (l !== 'ultra') await click(`[data-all-league=${l}]`);
    expect(now().all!.leagues).toEqual(['ultra']);
    expect($('#all-says').textContent).toMatch(/^For the top 100 species of Ultra League, keeps the best 100 IVs\./);
    expect($('#no-pvp').getAttribute('aria-pressed')).toBe('false');
  });
  it('can all go with one tap, for a player with no PvP, and come back with Undo or a tap', async () => {
    await click('#no-pvp');
    expect(now().all).toMatchObject({ leagues: [], cups: [] });
    expect($$('[data-all-league][aria-pressed=true]')).toHaveLength(0);
    expect($('#no-pvp').getAttribute('aria-pressed')).toBe('true');
    expect($('#all-says').textContent).toMatch(/^Nothing is kept for PvP/);
    expect($('#all-amount').closest('[hidden]')).not.toBeNull(); // nothing left for it to change
    expect(text('#before')).toMatch(/None are kept for PvP.*Always kept: 3-star raid attackers, Legendary, Mythical, Ultra Beasts/);
    expect(pieces()).toHaveLength(2);
    await click('#undo');
    expect(now().all!.leagues).toEqual(['great', 'ultra', 'master']);
    await click('#no-pvp');
    await click('[data-all-league=great]');
    expect(now().all!.leagues).toEqual(['great']);
    expect($('#no-pvp').getAttribute('aria-pressed')).toBe('false');
  });
  it('say the same once the last one goes off by itself', async () => {
    for (const l of ['great', 'ultra', 'master']) await click(`[data-all-league=${l}]`);
    expect($('#no-pvp').getAttribute('aria-pressed')).toBe('true');
    expect(pieces()).toHaveLength(2);
  });
});

describe('limited cups and Megas', () => {
  it('are ticked under the leagues, with how many are on', async () => {
    await kind('all');
    expect(text('#all-cups summary')).toBe('Limited cups');
    const cup = RANKINGS.cups[0];
    tick($<HTMLInputElement>(`[data-all-cup="${cup.id}"]`), true);
    tick($<HTMLInputElement>('#all-megas'), false);
    await settle();
    expect(now().all).toMatchObject({ cups: [cup.id], megas: false });
    expect(text('#all-cups summary')).toBe('Limited cups (1 on)');
    expect($$('[data-all-cup]')).toHaveLength(RANKINGS.cups.length);
  });
  it('keep one that ended to choose, apart from those there are now', async () => {
    await kind('all');
    const ended = RANKINGS.cups.filter((c) => c.ended), box = '#cups-ended', id = ended[0].id;
    expect(ended.length).toBeGreaterThan(0);
    expect($$(`${box} [data-all-cup]`)).toHaveLength(ended.length);
    expect($<HTMLDetailsElement>(box).open).toBe(false);
    expect(text(box)).toContain(`${ended[0].name} `);
    expect(text(box)).toMatch(/ranked [A-Z][a-z]+ \d+, \d{4}/);
    await open(allSetup({ all: { ...allPart(), cups: [id] } }));
    expect($<HTMLDetailsElement>(box).open).toBe(true); // or nobody would find what is on
    expect($<HTMLInputElement>(`[data-all-cup="${id}"]`).checked).toBe(true);
  });
  it('say so of a cup that is gone, which can still be turned off', async () => {
    await open(allSetup({ all: { ...allPart(), cups: ['gone-1500'] } }));
    expect(text('#all-cups')).toContain('gone no longer ranked, so nothing is kept for it');
    tick($<HTMLInputElement>('[data-all-cup=gone-1500]'), false);
    await settle();
    expect(now().all!.cups).toEqual([]);
    expect($$('[data-all-cup]')).toHaveLength(RANKINGS.cups.length);
  });
});

describe('the numbers', () => {
  beforeEach(() => kind('all'));
  it('must be in range', async () => {
    for (const [k, bad, good] of [['species', '1001', '1000'], ['top', '0', '4096'], ['rest', '4097', '0'], ['score', '101', '100'], ['near', '101', '100']]) {
      const box = `[data-all-own=${k}]`, wrong = () => $(box).getAttribute('aria-invalid') === 'true', was = $<HTMLInputElement>(box).value;
      for (const [v, is] of [[bad, true], [good, false], [was, false]] as const) {
        type($<HTMLInputElement>(box), v);
        await settle();
        expect(wrong(), `${k} ${v}`).toBe(is);
      }
    }
  });
  it('start from the level chosen once one is typed, and must be numbers', async () => {
    type($<HTMLSelectElement>('#all-amount'), 'fewer');
    await settle();
    expect($<HTMLInputElement>('[data-all-own=top]').value).toBe('50');
    type($<HTMLInputElement>('[data-all-own=rest]'), '3');
    await settle();
    expect(now().all).toMatchObject({ amount: 'own', own: { species: '100', top: '50', master: '10', rest: '3', score: '75', near: '90' } });
    expect($<HTMLSelectElement>('#all-amount').value).toBe('own');
    type($<HTMLInputElement>('[data-all-own=top]'), 'many');
    await settle();
    expect(document.querySelector('#result .copy')).toBeNull();
    expect(text()).toContain('PvP keepers, Best IVs kept for those');
    expect($('[data-all-own=top]').getAttribute('aria-invalid')).toBe('true');
    type($<HTMLInputElement>('[data-all-own=top]'), '60');
    await settle();
    expect($('[data-all-own=top]').getAttribute('aria-invalid')).not.toBe('true');
    expect(pieces()).toHaveLength(2);
  });
  it('ask nothing of a player with no PvP', async () => {
    type($<HTMLInputElement>('[data-all-own=top]'), '');
    await settle();
    expect(document.querySelector('#result .copy')).toBeNull();
    await click('#no-pvp');
    expect(pieces()).toHaveLength(2);
  });
  it('sort Legendary ones and keep raid attackers as asked', async () => {
    tick($<HTMLInputElement>('[data-all-special=legendary]'), false);
    await settle();
    expect(now().all!.sort).toEqual(['legendary']);
    expect(text()).toContain('Not protected in this setup: Legendary.');
    expect(text('#before')).toMatch(/Always kept: 3-star raid attackers, Mythical/);
    tick($<HTMLInputElement>('#all-raid-attack'), true);
    await settle();
    expect(now().all!.raidAttack).toBe(true);
    expect(text('#before')).toMatch(/Always kept: 3-star raid attackers with 15 Attack, Mythical/);
    type($<HTMLSelectElement>('#all-raid'), 'all');
    await settle();
    expect(text('#before')).toMatch(/Always kept: 3 stars with 15 Attack, Mythical/);
    type($<HTMLSelectElement>('#all-raid'), 'none');
    await settle();
    expect(document.querySelector('#all-raid-attack')).toBeNull();
    expect(now().all!.raid).toBe('none');
    expect(text('#before')).not.toContain('3-star raid attackers');
  });
});

describe('exceptions', () => {
  beforeEach(() => kind('all'));
  const add = async (name: string) => { $('#add').click(); await flush(); type($<HTMLInputElement>(`#sp-${$$('.exc').length - 1}`), name); await settle(); };
  it('have their own rules, none for PvP, or are left alone', async () => {
    await add('Azumarill');
    expect(now().targets).toMatchObject([{ species: 'azumarill', family: true }]);
    expect(text('.exc')).toContain('Same for its earlier evolutions, Marill and Azurill');
    await click('[data-ex-how="0|none"]');
    expect(now().targets[0].how).toBe('none');
    expect(text('.exc')).toContain('None is kept for this species in any league.');
    await click('[data-ex-how="0|leave"]');
    expect(now().targets[0].how).toBe('leave');
    expect(document.querySelector('[data-ex-stars]')).toBeNull();
    expect(text('.exc [data-toggle]')).toBe('Done');
    expect($('.exc [data-toggle]').getAttribute('aria-label')).toBe('Done with Azumarill');
    await click('.exc [data-toggle]');
    expect(text('.exc')).toContain('Left alone: never selected');
    expect($('.exc [data-toggle]').getAttribute('aria-label')).toBe('Edit Azumarill');
    expect(text('.facts')).toContain('1exception');
  });
  it('warn that one for a Legendary species has it sorted, wherever the page says those are not', async () => {
    await add('Azumarill');
    expect(document.querySelector('.exc .warn, #sorted-anyway')).toBeNull();
    await add('Mewtwo');
    const warning = 'Legendary Pokémon are left alone, but not with an exception like this: strings then select every Mewtwo that nothing here keeps. To never select one, choose Leave alone.';
    expect(text('.exc .warn')).toBe(warning);
    expect(text('#sorted-anyway')).toBe('Sorted all the same, by your exceptions: Mewtwo.');
    expect(text('#result')).toContain('Legendary (not Mewtwo)');
    await click('[data-ex-how$="|none"]');
    expect(text('.exc .warn')).toBe(warning);
    await click('[data-ex-how$="|leave"]');
    expect(document.querySelector('.exc .warn, #sorted-anyway')).toBeNull();
    // Where the player has them sorted anyway, there is nothing to warn of.
    await click('[data-ex-how$="|none"]');
    tick($<HTMLInputElement>('[data-all-special=legendary]'), false);
    await settle();
    expect(document.querySelector('.exc .warn, #sorted-anyway')).toBeNull();
  });
  it('say what they are, whether empty, unknown or like another, and what the rules above still do', async () => {
    expect(text('.all-h')).toMatch(/^Your exceptions A species you want to treat differently/);
    $('#add').click();
    await flush();
    expect(text('.exc b')).toBe('New exception');
    expect(document.querySelector('.exc [data-toggle]')).toBeNull(); // nothing to fold away yet
    type($<HTMLInputElement>('#sp-0'), 'Swampert');
    await settle();
    expect(text('.all-h')).toMatch(/^Your exceptions \(1\) These rules win over the ones above, league by league\./);
    expect(text('.exc')).toMatch(/By the rules above: Ultra League: best \d+/);
    expect(text('.exc')).not.toMatch(/By the rules above: Great/);
    await add('Swampert');
    expect(text('.twin')).toContain('Swampert has another exception: both count.');
    await open(allSetup({ targets: [{ species: 'nobody', family: true, rules: [rule('great')] }] }));
    expect(text('.exc b')).toBe('Unknown species');
    await click('.exc [data-toggle]');
    expect(text('.exc')).toContain("This species isn't in our data, so this exception does nothing.");
  });
  it('say what they do for 3-star ones, and can be removed with Undo', async () => {
    await add('Machamp');
    expect($('[data-ex-stars] option').textContent).toBe('As under What to keep (kept)');
    type($<HTMLSelectElement>('[data-ex-stars]'), 'false');
    await settle();
    expect(now().targets[0].stars).toBe(false);
    type($<HTMLSelectElement>('[data-ex-stars]'), 'attack');
    await settle();
    expect(now().targets[0].stars).toBe('attack');
    expect($<HTMLSelectElement>('[data-ex-stars]').value).toBe('attack');
    await click('.exc [data-del]');
    expect(now().targets).toEqual([]);
    await click('#undo');
    expect(now().targets).toHaveLength(1);
  });
  it('can be searched from 8 on, and an open one stays in sight', async () => {
    const targets = ['azumarill', 'medicham', 'swampert', 'lanturn', 'skarmory', 'umbreon', 'registeel', 'altaria'].map((species) => ({ species, family: true, rules: [rule('great')] }));
    await open(allSetup({ targets: targets.slice(1) }));
    expect(document.querySelector('#ex-find')).toBeNull();
    await open(allSetup({ targets }));
    const shown = () => $$('.exc').filter((x) => !x.hidden).map((x) => x.querySelector('b')!.textContent);
    type($<HTMLInputElement>('#ex-find'), '  ');
    await flush();
    expect(shown()).toHaveLength(8);
    await click('.exc [data-toggle]');
    type($<HTMLInputElement>('#ex-find'), ' skar ');
    await flush();
    expect(shown()).toEqual(['Azumarill', 'Skarmory']);
  });
  it('can be searched once there are many', async () => {
    const names = ['azumarill', 'medicham', 'swampert', 'lanturn', 'skarmory', 'umbreon', 'registeel', 'altaria', 'whiscash'];
    await open(allSetup({ targets: names.map((species) => ({ species, family: true, rules: [rule('great')] })) }));
    type($<HTMLInputElement>('#ex-find'), 'sKar');
    await flush();
    expect($$('.exc').filter((x) => !x.hidden).map((x) => x.querySelector('b')!.textContent)).toEqual(['Skarmory']);
    type($<HTMLInputElement>('#ex-find'), '');
    await flush();
    expect($$('.exc').filter((x) => !x.hidden)).toHaveLength(names.length);
  });
});

describe('what is asked first', () => {
  it('is whether Pokémon of any age are meant', async () => {
    await kind('all');
    await click('#before [data-days]');
    expect(text()).toContain('Pokémon of any age?');
    expect(document.querySelector('#result .copy')).toBeNull();
    await click('#any-age-ok');
    expect(pieces()).toHaveLength(2);
    expect(pieces()[0]).not.toContain('age');
    await click('#before [data-days]');
    expect(pieces()[0]).toContain('&age0-29&');
    await click('#before [data-days]'); // answered once for this setup
    expect(pieces()).toHaveLength(2);
  });
  it('says so when a link sorts Legendary ones', async () => {
    localStorage.clear();
    await open(allSetup({ all: { ...allPart(), sort: ['legendary', 'mythical'] } }));
    expect(text('body')).toContain('This link turns off protection for Legendary and Mythical.');
  });
});

it('says that XXL covers what is always XXL', async () => {
  await kind('all');
  expect(text('#keep')).toContain('XXL also keeps every Super Size Pumpkaboo and Gourgeist, as they are always XXL. Turn it off to sort them.');
});

describe('looking a species up', () => {
  beforeEach(() => kind('all'));
  it('says which rules keep it, and offers an exception', async () => {
    type($<HTMLInputElement>('#look-sp'), 'Marill');
    await flush();
    expect(text('#look-out')).toMatch(/Kept for PvP: ?As Azumarill: Great League: best 100, ranked \d+/);
    $('[data-look-add]').click();
    await settle();
    expect(now().targets.map((t) => t.species)).toEqual(['marill']);
    expect(document.activeElement!.id).toBe('card-h-0');
  });
  it('shows the rank, CP and stats of an IV in each league it is sorted for, and whether it is a keeper there', async () => {
    type($<HTMLInputElement>('#look-sp'), 'Marill');
    await flush();
    const ivs = async (...iv: string[]) => { iv.forEach((v, k) => type($<HTMLInputElement>(`[data-look-iv="${k}"]`), v)); await vi.waitFor(() => { if (!document.querySelector('.iv-one')) throw new Error('not yet'); }, 5000); await flush(); };
    await ivs('0', '15', '15');
    expect(text('.iv-one')).toContain('✓ Keeper: among the best 100');
    const cells = $$('.iv-one td').map((c) => c.textContent!);
    expect(text('.iv-one tbody th')).toMatch(/^Azumarill, Great League ?✓ Keeper: among the best 100$/);
    expect(+cells[1].replace(',', '')).toBeLessThanOrEqual(1500);
    await ivs('15', '0', '0');
    expect(text('#look-out')).not.toContain('✓ Keeper');
    type($<HTMLInputElement>('#look-sp'), 'Meditite');
    await flush();
    await ivs('8', '15', '15');
    const marks = () => $$('.iv-one tbody th > div').map((c) => `${/✓/.test(c.parentElement!.textContent!) ? '✓' : '✗'} ${c.textContent}`);
    expect(marks()).toEqual(['✓ Medicham, Great League', expect.stringMatching(/^✗ Medicham .Mega., (Great|Ultra) League$/), expect.stringMatching(/^✗ Medicham .Mega., (Great|Ultra) League$/)]); // no Medicham in Ultra or Master League, where it can't reach the CP
    await ivs('3', '15', '15'); // as a best buddy it has another rank and level
    expect(marks()).toEqual(['✓ Medicham (Mega), Ultra League', '✓ Medicham, Great League', '✓ Medicham as a best buddy, Great League', '✗ Medicham (Mega), Great League']);
    await ivs('15', '15', '14'); // Medicham's best for Ultra League but for one, which only its Mega is kept for
    expect(text('#look-says')).toContain("isn't a keeper");
    expect(text('#look-out')).not.toContain('✓ Keeper');
    type($<HTMLInputElement>('#look-sp'), 'Burm'); // no species yet, so nothing is said that could be read as being about it
    await flush();
    expect(text('#look-out')).toBe('Type its species and pick it from the list, then type its IVs.');
    $('#look-sp').dispatchEvent(new FocusEvent('focusout', { bubbles: true })); // an error here fails the run
    type($<HTMLInputElement>('#look-sp'), 'Ralts');
    await flush();
    await ivs('0', '14', '15');
    expect($$('.iv-one tbody th').map((c) => c.textContent)).toEqual(expect.arrayContaining([expect.stringMatching(/^(Gallade and Gardevoir|Gardevoir and Gallade), Great League/)]));
    expect(new Set($$('.iv-one tbody th').map((c) => c.textContent)).size).toBe($$('.iv-one tbody').length);
    type($<HTMLInputElement>('[data-look-iv="0"]'), '');
    await flush();
    expect(document.querySelector('.iv-one')).toBeNull();
  });
  it('says why a species is left alone', async () => {
    type($<HTMLInputElement>('#look-sp'), 'Mewtwo');
    await flush();
    expect(text('#look-out')).toContain('Mewtwo is left alone: Legendary Pokémon are never sorted');
    expect(text('.stays')).toContain('Left alone altogether: any too new to have a ranking.');
  });
  it('says what is kept of one that no ranking has: the best where it has the CP', async () => {
    type($<HTMLInputElement>('#look-sp'), 'Smeargle');
    await flush();
    expect(text('#look-out')).toContain('No Smeargle is kept for PvP: no ranking has it, and its CP is too low for the leagues you play.');
    await open(allSetup({ all: { ...allPart(), leagues: ['little'] } }));
    type($<HTMLInputElement>('#look-sp'), 'Smeargle');
    await flush();
    expect(text('#look-out')).toContain('Little Cup: best 100, in no ranking, but can reach 487 CP');
    await click('#no-pvp');
    expect(text('#look-out')).toContain('No Smeargle is kept for PvP.');
  });
});

describe("seeing what's kept for a species, beside the exceptions", () => {
  const ask = async (name: string) => { type($<HTMLInputElement>('#rule-sp'), name); await flush(); };
  const out = () => text('#rule-out'), rows = () => $$('.kept-for li').map((x) => `${x.querySelector('b')!.textContent}: ${[...x.querySelectorAll('span')].map((y) => y.textContent).join(' + ')}`);
  const buttons = () => $$('#ruled [data-look-add]').map((x) => x.textContent);
  it('is just above “+ Add an exception”, and not there for picked species', async () => {
    await kind('all');
    expect($('#targets').lastElementChild!.id).toBe('ruled');
    expect($('label[for=rule-sp]').textContent).toBe("See what's kept for a species");
    await kind('picked');
    expect(document.querySelector('#ruled')).toBeNull();
  });
  it('says what each league keeps and why, and which keep nothing', async () => {
    await kind('all');
    await ask('Medicham');
    expect(rows()[0]).toMatch(/^Medicham: Great League: best 100, ranked \d+/);
    expect(rows().slice(1)).toEqual([expect.stringMatching(/^As Medicham \(Mega\): /)]);
    expect(out()).toContain("Nothing for Master League: it doesn't do well enough there.");
    expect(now().targets).toEqual([]); // looking changes no setting
    await click('[data-all-league=great]'); // and follows the rules
    expect(rows().join()).not.toContain('Great League');
    expect(out()).not.toContain('for Great');
    await click('#no-pvp');
    expect(out()).toContain('No Medicham is kept for PvP.');
  });
  it('offers the exception for what it is kept as, filled in with the rules it goes by now', async () => {
    await kind('all');
    await ask('Marill');
    expect(rows()).toEqual([expect.stringMatching(/^As Azumarill: Great League: best 100/)]);
    expect(buttons()).toEqual(['Make an exception for Azumarill', 'Make an exception for Marill']);
    await click('#ruled [data-look-add]');
    expect(now().targets).toMatchObject([{ species: 'azumarill', rules: [{ league: 'great', topN: '100' }] }]);
    expect(document.activeElement!.id).toBe('card-h-0');
    expect($<HTMLInputElement>('#rule-sp').value).toBe(''); // the open card says the same
    await ask('Marill');
    expect(rows()[0]).toContain('As Azumarill: Your exception: Great: top 100');
    expect(buttons()[0]).toBe('Edit the exception for Azumarill');
    await click('[data-toggle="0"]');
    await click('#ruled [data-look-add]');
    expect(now().targets).toHaveLength(1);
    expect($('[data-toggle="0"]').getAttribute('aria-expanded')).toBe('true');
  });
  it('names the exception that says to keep none or to leave it alone', async () => {
    await open(allSetup({ targets: [{ species: 'azumarill', family: true, rules: [], how: 'none' }] }));
    await ask('Marill');
    expect(out()).toContain('No Marill is kept for PvP: your exception for Azumarill says so.');
    expect(buttons()).toEqual(['Edit the exception for Azumarill', 'Make an exception for Marill']);
    type($<HTMLInputElement>('#look-sp'), 'Marill');
    await flush();
    expect(text('#look-out')).toContain('No Marill is kept for PvP: your exception for Azumarill says so.');
    await open(allSetup({ targets: [{ species: 'azumarill', family: true, rules: [], how: 'leave' }] }));
    await ask('Marill');
    expect(out()).toContain('Marill is left alone: your exception says so.');
    expect(buttons()).toEqual(['Edit the exception for Azumarill']); // one for Marill would change nothing
  });
  it('says why one is never sorted, or not kept', async () => {
    await kind('all');
    await ask('Mewtwo');
    expect(out()).toContain('Mewtwo is left alone: Legendary Pokémon are never sorted');
    expect(document.querySelector('[data-look-check]')).toBeNull(); // no IV makes a difference
    await ask('Smeargle');
    expect(out()).toContain('No Smeargle is kept for PvP: no ranking has it');
  });
  it('answers only for a name that is whole, and says when none matches', async () => {
    await kind('all');
    await ask('Medicham');
    await ask('Medich');
    expect(out()).toMatch(/^Shows what your rules keep/);
    await ask('zzzz');
    expect(text('#rule-hint')).toContain('Nothing matches "zzzz"');
    await ask('Medicham');
    expect(text('#rule-hint')).toBe('');
    type($<HTMLInputElement>('[data-all-own=top]'), 'many');
    await settle();
    expect(out()).toBe('First fix the number marked under PvP keepers.');
  });
  it('keeps the species through Undo and another game language, and forgets it in another setup', async () => {
    await kind('all');
    await ask('Medicham');
    await click('[data-all-league=great]');
    $$('button').find((b) => b.textContent === 'Undo')!.click();
    await settle();
    expect(rows()[0]).toMatch(/^Medicham: Great League/);
    const lang = async (v: string, name: string) => { type($<HTMLSelectElement>('#o-lang') as unknown as HTMLInputElement, v); await vi.waitFor(() => { if ($<HTMLInputElement>('#rule-sp').value !== name) throw new Error('not yet'); }, 5000); };
    await lang('japanese', 'チャーレム');
    expect(rows()[0]).toMatch(/^チャーレム: Great League/);
    await lang('english', 'Medicham');
    await open(allSetup({ targets: [{ species: 'azumarill', family: true, rules: [], how: 'none' }] }));
    expect($<HTMLInputElement>('#rule-sp').value).toBe('');
  });
  it('takes the species to the IV check, or to what the strings wait for', async () => {
    await kind('all');
    await ask('Marill');
    await click('[data-look-check]');
    expect($<HTMLDetailsElement>('#rest').open).toBe(true);
    expect($<HTMLInputElement>('#look-sp').value).toBe('Marill');
    expect(document.activeElement).toBe($('[data-look-iv="0"]'));
    await open(allSetup({ catchDays: 0 })); // asks about age first
    await ask('Marill');
    expect(rows()).toHaveLength(1);
    await click('[data-look-check]');
    expect(document.activeElement).toBe($('#result'));
  });
});

it('copies the search for what is left, and the strings, as shown', async () => {
  await kind('all');
  const write = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
  $('#rest [data-xcopy]').click();
  await flush();
  expect(write.mock.calls.at(-1)![0]).toMatch(/^[\d,-]+&.*age0-29&(!\w+&)*!/);
  $('.piece .copy').click();
  await flush();
  expect(write.mock.calls.at(-1)![0]).toBe(pieces()[0]);
});

describe('what to do after the transfer', () => {
  it('comes below the way to look before it, closed until every paste was copied', async () => {
    await kind('all');
    const rest = () => $<HTMLDetailsElement>('#rest');
    expect(text('#rest > summary')).toBe('After you transfer: check what stayed');
    expect($('.review').compareDocumentPosition(rest()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(text('.how-steps')).toContain(`“${text('#rest > summary')}”`); // the steps name it
    expect(text('#rest')).toContain(`Once you have transferred what all ${pieces().length} pastes found`);
    expect(text('.review')).not.toContain('To see what stays instead'); // one search for that is enough
    const copies = $$('.piece .copy').length;
    for (let i = 0; i < copies; i++) {
      expect(rest().open).toBe(false);
      $$('.piece .copy')[i].click();
      await flush();
    }
    expect(rest().open).toBe(true);
  });
  it('searches for what the pastes sort, whatever the IVs, and nothing else', async () => {
    await kind('all');
    const write = navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
    $('#rest [data-xcopy]').click();
    await flush();
    const search = compile(write.mock.calls.at(-1)![0]);
    const finds = (dex: number) => search(plain(dex, dexInfo(dex), [1, 2, 3], 20));
    expect(finds(183)).toBe(true);
    expect(finds(150)).toBe(false); // Mewtwo: never sorted
    await open(allSetup({ maxLen: 1000 }));
    $('#rest [data-xcopy]').click();
    await flush();
    expect(write.mock.calls.at(-1)![0].length).toBeLessThanOrEqual(1000);
  });
  it('says what can go', async () => {
    await kind('all');
    expect(text('#rest')).toContain("Most of what stays isn't a keeper");
    expect(text('#rest')).toContain('Tag the keepers, so this search and later strings skip them. The others can go.');
    await open(allSetup({ guardsOff: [...migrate(example()).guardsOff, '!#', '!favorite'] }));
    expect(text('#rest')).toContain('turn on Favorited or Tagged under What to keep. The others can go.');
  });
});

it('says when the last copy was, and how far back to go', async () => {
  await kind('all');
  $$('.piece .copy').forEach((b) => b.click());
  await flush();
  const all = JSON.parse(localStorage.getItem('ivsieve-copied')!);
  for (const k in all) all[k].at -= 41 * 86_400_000;
  localStorage.setItem('ivsieve-copied', JSON.stringify(all));
  await reopen(location.hash);
  await settle();
  expect(text('.since')).toContain('You last copied these strings 41 days ago. Use 42 days');
  await click('.since [data-days]');
  expect(now().catchDays).toBe(42);
  expect(text('.since')).toContain('42 days covers everything since.');
});
