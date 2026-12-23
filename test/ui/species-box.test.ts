// @vitest-environment jsdom
/** The species box points at what the player likely meant: their own language's names, or the cards one tap made. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

const hint = () => $('#sp-0').closest('.card')!.querySelector<HTMLElement>('[data-shint]')!;
const pick = async (name: string) => { type($<HTMLInputElement>('#sp-0'), name); $('[data-pick]').click(); await settle(); };
beforeAll(async () => {
  Object.defineProperty(navigator, 'language', { configurable: true, value: 'de-DE' });
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'gloom', family: true, rules: [rule('great')] }] })}`);
  await settle();
}, 60_000);

describe('typing another species in a card made by "Sort for all"', () => {
  it('says the others are still sorted, and drops them in one tap that can be undone', async () => {
    $('[data-evo-all]').click();
    await settle();
    expect($$('.card').length).toBe(2);
    await pick('Azumarill');
    expect(hint().textContent).toContain("You're still sorting 1 other species.");
    hint().querySelector('button')!.click();
    await settle();
    expect($$('.card').length).toBe(1);
    $('#undo').click();
    await settle();
    expect($$('.card').length).toBe(2);
  }, 60_000);
});

describe("a name in the phone's language, with the game language still English", () => {
  it('offers that language in one tap', async () => {
    type($<HTMLInputElement>('#sp-0'), 'Bisaflor');
    const b = hint().querySelector('button')!;
    expect(b.textContent).toBe('My game is in Deutsch');
    b.click();
    await settle();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('german');
  }, 60_000);
});
