// @vitest-environment jsdom
/** What each species card shows and leaves out, by what is on it: nothing yet, a regular form, a Mega. */
import { beforeAll, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';

beforeAll(async () => { await boot(); }, 60_000);
const card = (i: number) => $(`.card[data-i="${i}"]`);
const check = (i: number) => $(`.card[data-i="${i}"] .ivcheck summary`).textContent;
const earlier = (i: number) => document.querySelector(`[data-t="${i}"][data-k="family"]`);
const pick = async (i: number, name: string) => { type($<HTMLInputElement>(`#sp-${i}`), name); await settle(); };

it('a lone card is open, with no way to remove it', () => {
  expect(card(0).classList.contains('closed')).toBe(false);
  expect($$('[data-del]')).toHaveLength(0);
  expect($$('.example-note')).toHaveLength(1);
  expect([...card(0).querySelectorAll('.ivrow label')].map((l) => l.textContent)).toEqual(['Attack', 'Defense', 'HP']);
});
it('a card with no species yet speaks of Pokémon, and says nothing is wrong', async () => {
  $<HTMLButtonElement>('#add').click();
  await settle();
  expect(check(1)).toBe("Check one Pokémon's IVs");
  expect(card(1).textContent).not.toContain("isn't in our data");
  expect(card(1).classList.contains('closed')).toBe(false);
  expect(card(1).querySelector('.example-note')).toBeNull(); // the example is the first card
  expect($$('[data-del]')).toHaveLength(2);
});
it("a Mega's IVs are checked, and its earlier evolutions covered, as its regular form", async () => {
  await pick(1, 'Mega Salamence');
  expect(check(1)).toBe("Check one Salamence's IVs");
  expect(earlier(1)).not.toBeNull();
  expect($('[data-fam="1"]').classList.contains('bare')).toBe(false); // it has species to add
  await pick(1, 'Mega Kangaskhan');
  expect(check(1)).toBe("Check one Kangaskhan's IVs");
  expect(earlier(1)).toBeNull(); // it has none
});
