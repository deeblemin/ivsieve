// @vitest-environment jsdom
/** A link's word fixes would replace the player's own: they confirm first, and switching back brings theirs back. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const mine: State = { ...example(), catchDays: 5 };
const friends: State = { ...example(), catchDays: 9, lang: 'spanish', words: { shiny: 'brillante' } };
const wait = () => new Promise((r) => setTimeout(r, 400));
const device = () => JSON.parse(localStorage.getItem('ivsieve-lang')!);

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  // English in use here, with the player's own Spanish fix kept from an earlier switch.
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'english', words: {}, chosen: true, fixes: { spanish: { shiny: 'brillo' } } }));
  await boot(`?s=${encodeState(friends)}`);
}, 60_000);

describe("switching to a link's language whose fixes differ from the player's own", () => {
  it('asks first, naming the word, yours and the link\'s', () => {
    ($('#link-lang') as HTMLButtonElement).click();
    const ask = $('.replace-ask').textContent ?? '';
    expect(ask).toMatch(/replaces your own word fix for Español/);
    expect(ask).toContain('brillo');
    expect(ask).toContain('brillante');
    expect($('#link-lang')).toBeNull();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('english');
  });
  it('keeps everything on "Keep mine"', () => {
    ($('#link-replace-no') as HTMLButtonElement).click();
    expect($('.replace-ask')).toBeNull();
    expect($('#link-lang')).not.toBeNull();
    expect(device().fixes.spanish).toEqual({ shiny: 'brillo' });
  });
  it('switches on "Replace my fixes"', async () => {
    ($('#link-lang') as HTMLButtonElement).click();
    ($('#link-replace-yes') as HTMLButtonElement).click();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    await wait();
    expect(device()).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' } });
  });
  it("brings the player's own fixes back on switching back", async () => {
    ($('#link-lang') as HTMLButtonElement).click();
    await wait();
    expect(device().lang).toBe('english');
    expect(device().fixes.spanish).toEqual({ shiny: 'brillo' });
  });
});
