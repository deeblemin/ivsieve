// @vitest-environment jsdom
/** Words added since others checked a language on a device (genders) are still checked here when its defaults are trusted. */
import { vi } from 'vitest';
// As it was before the gender and size words were checked on a device in Spanish: they're asked even when trusted.
vi.mock('../../src/app/i18n', async (orig) => ({ ...(await orig<typeof import('../../src/app/i18n')>()), ADDED_SINCE: { spanish: ['male', 'female', 'xs', 'xl'] } }));
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, openWords } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { wordsFor } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'spanish', targets: [{ species: 'indeedee_female', family: true, rules: [rule('great')] }] };

beforeAll(async () => {
  Object.defineProperty(navigator, 'language', { configurable: true, value: 'es-ES' }); // so nothing to tell apart: twin-language.test.ts has the rest
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-trust', JSON.stringify(['spanish']));
  await boot();
}, 60_000);

describe('a word added since the device check by others', () => {
  it('holds the strings back until it is checked here, even with the defaults trusted', async () => {
    await settle();
    expect(pieces()).toEqual([]);
    await openWords();
    expect($('#words-left').textContent).toMatch(/^2 new words need checking/);
  });
  it('gives strings using it once it is checked', async () => {
    for (const w of ['male', 'female']) tick($<HTMLInputElement>(`[data-wans="${w}"][value="ok"]`), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces().join(' ')).toContain(wordsFor('spanish').female);
  });
});
