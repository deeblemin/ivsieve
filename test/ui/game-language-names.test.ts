// @vitest-environment jsdom
/** Species names follow the game language: on the card, in suggestions, in the setup's name; either name finds one. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

const mine: State = { ...example(), lang: 'french', targets: [{ species: 'medicham', family: true, rules: [rule('great')] }] };
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const box = () => $<HTMLInputElement>('#sp-0');

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Medicham'))); // named by the page, in English
  await boot();
  await settle();
}, 60_000);

describe('species names in the game language', () => {
  it('shows both names on the card and the game-language name in the box', () => {
    expect($('.card h3').textContent).toBe('Charmina · Medicham');
    expect(box().value).toBe('Charmina');
    expect($('.lang-box').textContent).toContain('Species names follow your game language');
  });
  it('renames a setup the page named, but in the game language', async () => {
    type(box(), 'Charmina'); // any change saves
    await settle();
    expect(saved().setups[0].name).toBe('Charmina');
  });
  it('suggests by either name, showing both', async () => {
    box().focus();
    type(box(), 'chenis');
    await settle();
    expect($$('#sl-0 li span')[0].textContent).toBe('Cheniselle (Cape Plante, Cape Sable & Cape Déchet) · Wormadam (Plant, Sandy & Trash)');
    type(box(), 'Azumaril');
    await settle();
    expect($$('#sl-0 li span').map((x) => x.textContent)).toContain('Azumarill');
  });
  it('accepts a name typed in English', async () => {
    type(box(), 'Registeel');
    await settle();
    expect($('.card h3').textContent).toBe('Registeel');
    expect(saved().setups[0].name).toBe('Registeel');
    type(box(), 'Ossatueur (Forme d\u2019Alola)');
    await settle();
    expect($('.card h3').textContent).toBe('Ossatueur (Forme d\u2019Alola) · Marowak (Alolan)');
  });
});

describe('switching the game language', () => {
  it('renames setups the page named in the old language, and they go on following the species', async () => {
    type(box(), 'Medicham');
    await settle();
    expect(saved().setups[0].name).toBe('Charmina');
    type($<HTMLSelectElement>('#o-lang'), 'german');
    await settle();
    expect(saved().setups[0].name).toBe('Meditalis');
    type(box(), 'Azumarill');
    await settle();
    expect(saved().setups[0].name).toBe('Azumarill');
    type(box(), 'Medicham');
    await settle();
    expect(saved().setups[0].name).toBe('Meditalis');
  });
  it('leaves a name the player typed alone', async () => {
    type($<HTMLInputElement>('#setup-name'), 'My medicham');
    await new Promise((r) => setTimeout(r, 500)); // the name is saved once typing pauses
    expect(saved().setups[0].name).toBe('My medicham');
    type($<HTMLSelectElement>('#o-lang'), 'french');
    await settle();
    expect(saved().setups[0].name).toBe('My medicham');
  });
});
