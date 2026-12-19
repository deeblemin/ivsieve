// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { fresh, parseStore, serialize } from '../../src/app/setups';

/** The player already uses English here; a friend's link is set up for Spanish with a word fix. */
const mine: State = { ...example(), catchDays: 5 };
const friends: State = { ...example(), catchDays: 9, lang: 'spanish', words: { shiny: 'brillante' } };

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot(`?s=${encodeState(friends)}`);
}, 60_000);

const langSelect = () => $<HTMLSelectElement>('#o-lang').value;

describe("opening a link in another language than the player's own", () => {
  it("keeps the player's language and offers the link's in the note", () => {
    expect(langSelect()).toBe('english');
    const note = $('.shared-note').textContent ?? '';
    expect(note).toMatch(/set up for Español.*still using your game language, English/s);
    expect(note).toMatch(/changes it for every setup on this device/);
    expect($('#link-lang').textContent).toBe('Switch my game language to Español (España)');
  });
  it("switches to the link's language and words, without saving a new setup", async () => {
    ($('#link-lang') as HTMLButtonElement).click();
    expect(langSelect()).toBe('spanish');
    expect($('.shared-note').textContent).toMatch(/shiny as "brillante".*check its words/s);
    expect($('#link-lang').textContent).toBe('Switch back to English');
    await new Promise((r) => setTimeout(r, 400));
    // The device's game language changed, for every setup; the setups themselves didn't.
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' }, chosen: true });
    expect(parseStore(localStorage.getItem('ivsieve-setups'), null).store!.setups).toHaveLength(1);
    expect($('#shared-keep')).not.toBeNull();
  });
  it('switches back', async () => {
    ($('#link-lang') as HTMLButtonElement).click();
    expect(langSelect()).toBe('english');
    await new Promise((r) => setTimeout(r, 400));
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!).lang).toBe('english');
  });
});
