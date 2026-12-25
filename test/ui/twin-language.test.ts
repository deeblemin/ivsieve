// @vitest-environment jsdom
/** Español for Spain and for Latin America differ in their protection words, and a wrong word protects nothing: before a
 * trusted language with a twin is relied on, one word that tells them apart is checked, unless the phone says which it is. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, openWords } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { LANGUAGES, VERIFIED, twinWord } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'spanish', guardsOff: ['!adventureeffect'] }; // its word is asked about too, until checked on a device
beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot();
  await settle();
}, 60_000);

describe('a trusted language with a regional twin', () => {
  it('holds the strings back for the one word that tells them apart', async () => {
    expect(pieces()).toEqual([]);
    expect($('#words-status').textContent).toMatch(/^One word needs checking, to tell Español \(España\) from the game's other version: shiny \(/);
  });
  it('gives them once it is checked', async () => {
    await openWords();
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  });
  it('has a word to ask about for every trusted language with a twin', () => {
    const base = (c: string) => LANGUAGES[c].name.replace(/\s*\(.*$/, '');
    for (const c of Object.keys(VERIFIED)) {
      const twins = Object.keys(LANGUAGES).filter((x) => x !== c && !LANGUAGES[x].blocked && base(x) === base(c));
      expect(!!twinWord(c, ['shiny', 'lucky', 'favorite']), c).toBe(twins.length > 0);
    }
  });
});
