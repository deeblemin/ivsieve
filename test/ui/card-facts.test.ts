// @vitest-environment jsdom
/**
 * What a card says about its own spreads depends only on its species and spreads, never on how it was added or what
 * else is listed; and adding a species from an evolution note copies only the spreads it can use.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

const announced: string[] = []; // all of it: on a busy machine the next thing can be said before the test looks
let watch: MutationObserver;
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'salamence', family: true, rules: [rule('great'), rule('ultra')] }] })}`);
  watch = new MutationObserver(() => { const t = document.getElementById('announce')?.textContent; if (t) announced.push(t); });
  watch.observe(document.getElementById('announce')!, { childList: true, characterData: true, subtree: true });
}, 60_000);
afterAll(() => watch.disconnect()); // the page is gone after this

const spreads = (i: number) => $$(`.card[data-i="${i}"] .rhead`).map((h) => h.textContent);

describe('adding a species from the evolution note', () => {
  it('copies only the spreads it can reach, and says what was left off', async () => {
    $<HTMLButtonElement>('[data-evo-add="0|shelgon"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence', 'Shelgon']);
    expect(spreads(1)).toEqual(['Great League']);
    expect(announced.join('\n')).toContain("Ultra League left off for Shelgon: it can't reach the cap.");
  });
});

describe('card facts', () => {
  it('a spread whose cap the species can\'t reach is said on the card, even beside its evolution', async () => {
    $<HTMLButtonElement>('[data-addrule="1"][data-league="ultra"]').click();
    await settle();
    expect($('[data-evo="1"]').textContent).toContain("Shelgon's best is CP 2,324 (level 51, best buddy), under Ultra League's 2,500 cap");
  });
});
