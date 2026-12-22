// @vitest-environment jsdom
/** The language check is long, so a player who did it once shouldn't be asked again by anything but a word change. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type, openWords } from './setup';
import { example, type State } from '../../src/app/state';
import { addSetup, fresh, parseStore, serialize } from '../../src/app/setups';
import { langSig } from '../../src/app/i18n';

const words = { shiny: 'brillante' };
const mine: State = { ...example(), lang: 'spanish', words };

beforeAll(async () => {
  localStorage.setItem('ivsieve-check-here', JSON.stringify(['spanish'])); // check each word here, not used like English
  localStorage.setItem('ivsieve-setups', serialize(addSetup(fresh(mine, 'Mine'), mine, 'Also mine').store));
  localStorage.setItem('ivsieve-langok', JSON.stringify([langSig('spanish', words)]));
  await boot();
}, 60_000);

const ready = () => pieces().length > 0 && /brillante/.test(pieces().join(' '));
const stored = () => parseStore(localStorage.getItem('ivsieve-setups'), null).store!;

describe('a player who confirmed their language once', () => {
  it('gets strings in it straight away', () => {
    expect(ready()).toBe(true);
  });
  it('gets their confirmed words back on choosing the language again', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'english');
    await settle();
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect($('#words-status').textContent).toMatch(/^✓ All \d+ words checked$/);
    await openWords();
    expect($<HTMLInputElement>('[data-word="shiny"]').value).toBe('brillante');
    ($('#words-done') as HTMLButtonElement).click();
    expect(ready()).toBe(true);
  });
  it('starts a new setup in the same language and words', async () => {
    ($('#setup-new') as HTMLButtonElement).click();
    await settle();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    const st = stored();
    expect(st.setups).toHaveLength(3);
    expect(st.setups.every((x) => x.state.lang === 'spanish' && x.state.words.shiny === 'brillante')).toBe(true);
  });
  it('keeps the language when a setup is reset', async () => {
    ($('#reset') as HTMLButtonElement).click();
    await settle();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    expect(ready()).toBe(true);
  });
});
