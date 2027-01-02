// @vitest-environment jsdom
/** All that is said around the strings for picked species, for a setup with one and one with many: what they take, what stays, and the steps. */
import { beforeEach, describe, expect, it } from 'vitest';
import { $, $$, pause, pieces, reopen, settle, tick, type } from './setup';
import { capitalsHtml, tagRisks } from '../../src/app/beforeCopying';
import { allPart, encodeState, example, migrate, rule, SCHEMA, type State, type Target } from '../../src/app/state';
import { addSetups, serialize, type Incoming } from '../../src/app/setups';
import { TYPES } from '../../src/app/translate';

const t = (species: string, more: Partial<Target> = {}): Target => ({ species, family: true, rules: [rule('great')], ...more });
const open = async (st: Partial<State>) => { await reopen(`#s=${encodeState({ ...example(), ...st })}`); await settle(); };
const text = (s: string | Element) => (typeof s === 'string' ? $(s) : s).textContent!.replace(/\s+/g, ' ').trim();
const items = (s: string) => $$(`${s} li`).map(text);
const stays = () => $$('#result .keeps ul')[0], not = () => $$('#result .keeps ul')[1];
const ON = 'costume, Dynamax, lucky, purified, knows a special move, has an Adventure Effect';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('beside the strings', () => {
  it('for one species, alone and of any age', async () => {
    await open({ targets: [t('medicham', { family: false })] });
    expect(text('#before')).toBe('What these can transfer Medicham, except your keepers: the top 100 for Great League. Pokémon of any age. Only the last 3 days Always kept: shiny, shadow, costume, Dynamax and 18 more. Not kept: traded, near the Great or Ultra League CP cap and 3 stars or better. Change what to keep');
    expect($$('#result .keeps ul')).toHaveLength(2);
    expect([...stays().children].map(text)).toEqual(['Keepers for Medicham (Great)', 'Hundos, functional hundos and nundos', "The ones left to check: non-keepers the search can't tell apart from keepers.",
      `Protected: shiny, shadow, ${ON}, favorited, tagged, XXL, XXS, any background, Gigantamax, being hyper trained, ever your buddy, above level 40, has a second charged attack and ever Mega Evolved. The percentage doesn't count these.`,
      'Catches that arrive with a Mega Level, as from some raid events: they count as Mega Evolved.']);
    expect(text(not())).toBe('Unless you favorite or tag them, or turn it on under What to keep: traded, near the Great or Ultra League CP cap, 3 stars or better, old Pokémon and ones you like for other reasons.');
    expect(text($$('#result .facts div')[0])).toBe('1paste');
    expect(text('.piece .phead')).toMatch(/^Paste this[\d,]+ of 5,000 characters$/);
    expect(text('.piece .copy')).toBe('Copy');
    expect($('.piece code').getAttribute('aria-label')).toMatch(/^The string, [\d,]+ characters$/);
    expect(text('#bar-text')).toMatch(/^1 paste · \d+\.\d% left to check$/);
    expect($('#result .only-for')).toBeNull();
    expect(items('.how-steps')).toEqual(['Copy a string and paste it into the search bar of your Pokémon storage.', "Check that the search box ends with the text shown under the string. If it doesn't, don't transfer.", 'Long-press any result, tap Select All, then transfer.', 'Repeat for each paste if there is more than one.',
      'Legendary or Mythical? The game selects them in bulk only once you allow it in its settings.', 'What remains could still be a keeper. Find its exact IVs, enter them under “Check one … IVs” on its card, and tag real keepers: later strings skip tagged Pokémon.']);
    expect(text('.steps')).toBe('In the game: copy, paste into the Pokémon search, check how it ends, tap Select All, transfer.');
    expect(items('.review')[0]).toMatch(/^Paste the string above, tap Select All, and add the tag sieve instead of transferring\./);
    expect(text('.review > .meta')).toBe('To see what stays instead: your keepers and the ones left to check.');
    expect(text($$('.review .mini')[1])).toBe('308&!#sieve');
  });
  it('for many, with recent catches, protections off, and terms of the player', async () => {
    await open({ catchDays: 5, guardsOff: [...example().guardsOff, 'mega0', '!shiny', '!#'], extraGuards: '!furret,ditto&!old',
      targets: [t('vaporeon'), t('medicham', { rules: [{ ...rule('great'), topN: '50', rankBy: 'bulk', topAtkMin: '5' }, rule('ultra')] }), t('lanturn', { rules: [{ ...rule('great'), mode: 'stats' }] }), t('swampert'), t('umbreon')] });
    const list = 'Vaporeon (Great), Medicham (Great top 50 by bulk, Attack 5+; Ultra), Lanturn (Great custom), Swampert (Great)';
    expect(text('#before')).toBe(`What these can transfer These and their earlier evolutions, except your keepers for each: ${list} and 1 more. Only Pokémon caught in the last 5 days. Any age Always kept: shadow, costume, Dynamax, lucky and 15 more. Not kept: traded, near the Great or Ultra League CP cap and 3 stars or better (for raids). Change what to keepYour own search terms (!furret,ditto and !old) are added as you typed them, so check that they do what you want. The percentage doesn't count them.`);
    expect([...stays().children].map(text)).toEqual([`Keepers for ${list}, Umbreon (Great)`, 'Hundos, functional hundos and nundos', expect.stringMatching(/^The ones left to check/), 'Older catches',
      `Protected: shadow, ${ON}, favorited, XXL, XXS, any background, Gigantamax, being hyper trained, ever your buddy, above level 40 and has a second charged attack. The percentage doesn't count these.`,
      "Anything your own search terms leave out (!furret,ditto and !old). The percentage doesn't count it."]);
    expect(text(not())).toBe('Unless you favorite them, or turn it on under What to keep: tagged, shiny, ever Mega Evolved, traded, near the Great or Ultra League CP cap, 3 stars or better (for raids), old Pokémon and ones you like for other reasons.');
    expect($$('#result .warn').map(text)).toContain('Not protected in this setup: Tagged (any tag), Shiny and Ever Mega Evolved. Change it under What to keep.');
    expect(text('.review > .meta')).toBe('To see what stays instead, from Pokémon caught in the last 5 days: your keepers and the ones left to check.');
    expect(text($$('.review .mini')[1])).toMatch(/^133,134,170,171,197,258,259,260,307,308&age0-4&!#sieve$/);
    expect(items('.how-steps').at(-1)).toMatch(/and favorite real keepers: later strings skip favorites\.$/);
  });
  it('for several pastes, which are numbered, with a batch each is only for', async () => {
    await open({ catchDays: 3, prefer: 'left', targets: [t('swampert'), t('medicham'), t('azumarill'), t('umbreon'), t('lanturn')] });
    const k = pieces().length;
    expect(k).toBeGreaterThan(1);
    expect($$('.piece .phead b').map(text)).toEqual(Array.from({ length: k }, (_, i) => `Paste ${i + 1} of ${k}`));
    expect($$('.piece .copy').map(text)).toEqual(Array.from({ length: k }, (_, i) => `Copy paste ${i + 1}`));
    expect($$('.piece .only-for').map(text)).toEqual(Array(k).fill('Only selects Pokémon caught in the last 3 days.'));
    expect($$('.piece code[role=group]')[1].getAttribute('aria-label')).toMatch(/^String 2, /);
  });
  it('for Shadow ones alone, a Mega, and a card for one evolution among others', async () => {
    await open({ guardsOff: ['!shadow'], guardsOn: ['shadow'], targets: [t('swampert_mega', { rules: [{ ...rule('ultra'), cpMin: '2400' }] })] });
    expect(text('#before')).toMatch(/^What these can transfer Only Shadow Pokémon: Swampert, Marshtomp and Mudkip, except your keepers: the top 100, CP 2,400\+ for Ultra League, as Swampert \(Mega\)\. Pokémon of any age\./);
    expect([...stays().children].map(text)).toContain("Every Pokémon that isn't a Shadow");
    expect(text('#bar-text')).toMatch(/^Shadow only · /);
  });
  it('says so where nothing of any evolution is on the list: each species by itself', async () => {
    await open({ targets: [t('medicham', { family: false }), t('lapras')] });
    expect(text('#before')).toContain('What these can transfer These, except your keepers for each: Medicham (Great) and Lapras (Great).');
  });
});

describe('other evolutions of the same Pokémon', () => {
  const asks = () => $$('#result p').filter((p) => p.querySelector('[data-evo-add]') || /aren't protected|isn't protected/.test(p.textContent!)).map(text);
  it('are named with a button for each, or for all when there are several', async () => {
    await open({ targets: [t('poliwrath')] });
    expect(asks()).toEqual(["Poliwhirl's best for Politoed isn't protected. If you want any, add it before you transfer. Add Politoed"]);
    await open({ targets: [t('hitmonlee')] });
    expect(asks()).toEqual(["Tyrogue's best for Hitmonchan or Hitmontop aren't protected. If you want any, add them before you transfer. Add all 2"]);
    await open({ targets: [t('vaporeon'), t('umbreon'), t('espeon'), t('jolteon')] });
    expect(asks()).toEqual(["Eevee's best for its 4 other evolutions aren't protected. If you want any, add them before you transfer. Add all 4"]);
  });
  it('are not named where each is on the list, or the card is for one species alone', async () => {
    await open({ targets: [t('poliwrath'), t('politoed')] });
    expect(asks()).toEqual([]);
    await open({ targets: [t('poliwrath', { family: false })] });
    expect(asks()).toEqual([]);
  });
});

it('one rule for two leagues is said once, and other ones apart', async () => {
  await open({ targets: [t('medicham', { rules: [rule('great'), rule('ultra'), { ...rule('master'), topN: '20' }] })] });
  expect(text('#before p')).toBe('Medicham and Meditite, except your keepers: the top 100 for Great League and Ultra League and the top 20 for Master League.');
});

it('what the player switched off for all new setups is said plainly, and only what is off beyond that is a warning', async () => {
  const off = (guardsOff: string[]): Partial<State> => ({ targets: [t('medicham')], guardsOff: [...example().guardsOff, ...guardsOff] });
  localStorage.setItem('ivsieve-starts', JSON.stringify({ schema: SCHEMA, guardsOff: ['!xxs', '!favorite', '!#'], guardsOn: [], extraGuards: '', keepHundo: true, keepFunctional: true, keepNundo: true }));
  await open(off(['!xxs', '!favorite', '!#', '!lucky']));
  expect($$('#result .warn').map(text)).toContain('Not protected in this setup: Favorited, Tagged (any tag) and Lucky. Change it under What to keep.');
  expect($$('#result .hint').map(text)).toContain('Not kept, as you chose for new setups: xXS.'.replace('xXS', 'XXS'));
  expect(text(not())).toBe('Unless you turn it on under What to keep: favorited, tagged, lucky, XXS, traded, near the Great or Ultra League CP cap, 3 stars or better, old Pokémon and ones you like for other reasons.');
});

describe('strings copied before', () => {
  const copyAll = async () => { for (const b of $$('[data-copy]')) { b.click(); await pause(50); } };
  it('now protect more, which is named, and are to be saved again', async () => {
    await open({ guardsOff: ['!shiny'], targets: [t('medicham')] });
    await copyAll();
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), true);
    await settle();
    expect(text('#changed-copy p')).toBe('You changed what these strings keep since you copied them. They now protect Pokémon that match: shiny. If you saved strings for this species in the game, save these instead.');
    type($<HTMLInputElement>('[data-k="topN"]'), '60');
    await settle();
    expect(text('#changed-copy p')).toContain('shiny');
  });
});

describe('other setups here', () => {
  const have = (...list: Incoming[]) => { const s = addSetups(null, list, (id) => id).store!; s.current = s.setups[0].id; localStorage.setItem('ivsieve-setups', serialize(s)); };
  const of = (...targets: Target[]): State => ({ ...example(), targets });
  it('are named, three at most, when these strings could take their keepers', async () => {
    const ultra = (...ids: string[]) => of(...ids.map((id) => t(id, { rules: [rule('ultra')] })));
    have({ name: 'A', state: of(t('medicham'), t('swampert')) }, ...['B', 'C', 'D', 'E'].map((name) => ({ name, state: ultra('medicham') })));
    await reopen(); await settle();
    expect(text('#clash')).toBe("Your setups “B” (Medicham), “C” (Medicham), “D” (Medicham) and 1 more also keep some of these Pokémon, and these strings don't protect their keepers.");
    expect(text('#clash-fix')).toMatch(/^To protect them too, add their rules for Medicham \(Ultra: top 100/);
  });
  it('for all species keep to themselves here, and one never changed is no setup', async () => {
    have({ name: 'A', state: of(t('medicham')) }, { name: 'All', state: migrate({ ...example(), targets: [], catchDays: 30, all: allPart() }) });
    await reopen(); await settle();
    expect($('#clash')).toBeNull();
  });
});

describe('what a tag can not be named', () => {
  it('is each word the strings use, with the 18 types as one and the numbers as one', () => {
    const keys = (...texts: string[]) => [...tagRisks(texts).keys()];
    const types = TYPES.map((x) => `!@3${x}`).join('&');
    expect(keys('184&!shiny&!#&0*,3attack&cp10-20')).toEqual(['shiny']);
    expect(keys('184&!@3fire&!shiny')).toEqual(['fire', 'shiny']); // a term of the player's, not the strings' own
    expect(keys(`184&${types}&!shiny`)).toEqual(['shiny', '@type', '@number']);
    expect(tagRisks([`6,184&${types}`]).get('@number')!.html).toContain('>6<');
    expect(tagRisks([`184,6&!183,1attack&!26,0hp&${types}`]).get('@number')!.html).toContain('>183<'); // the first one left out
    expect(tagRisks([types]).get('@number')!.html).toContain('>25<');
    expect(keys('!&!shiny')).toEqual(['shiny']);
  });
  it('is said of capitals too, by the first word that has any', () => {
    const said = document.createElement('p');
    said.innerHTML = capitalsHtml(tagRisks(['!4*&!shiny&!traded']).values());
    expect(said.textContent).toBe('With capitals too: “Shiny” is just as risky as “shiny”.');
    expect(capitalsHtml(tagRisks(['!色違い']).values())).toBe('');
  });
});
