// @vitest-environment jsdom
/** Checking words means leaving for the game; if the phone reloads the page meanwhile, the check reopens where it was. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const mine: State = { ...example(), lang: 'spanish', words: {} };

beforeAll(async () => {
  localStorage.setItem('ivsieve-check-here', JSON.stringify(['spanish'])); // check each word here, not used like English
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  sessionStorage.setItem('ivsieve-wordcheck-open', 'spanish');
  await boot();
}, 60_000);

describe('reloading while the word check is open', () => {
  it('reopens it, focused on the first word to check', () => {
    expect($<HTMLDialogElement>('#word-panel').open).toBe(true);
    expect((document.activeElement as HTMLInputElement | null)?.dataset.wans).toBe('shiny');
  });
  it('forgets it once closed', () => {
    ($('#words-done-2') as HTMLButtonElement).click();
    expect(sessionStorage.getItem('ivsieve-wordcheck-open')).toBeNull();
  });
});
