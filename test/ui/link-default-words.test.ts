// @vitest-environment jsdom
/** A friend's link uses the default words; the player has their own fix, and marked the default wrong on this device. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { LANGUAGES } from '../../src/app/i18n';
import { answer, wordsToAsk, type WordStore } from '../../src/app/wordCheck';

const fix = { lucky: 'afortunado' };
const mine: State = { ...example(), catchDays: 5, lang: 'spanish', words: fix };
const friends: State = { ...example(), catchDays: 9, lang: 'spanish', words: {} };
const device = () => JSON.parse(localStorage.getItem('ivsieve-lang')!);

beforeAll(async () => {
  let st: WordStore = answer({}, 'spanish', 'lucky', 'wrong', {});
  for (const w of wordsToAsk(mine)) st = answer(st, 'spanish', w, 'ok', fix);
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-words', JSON.stringify(st));
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'spanish', words: fix, chosen: true }));
  await boot(`?s=${encodeState(friends)}`);
}, 60_000);

describe('a link with the default words, for a player with their own fix', () => {
  it('says the link uses the default words', () => {
    expect($('.shared-note').textContent).toMatch(/This link uses the default words for Español \(España\)\. You're still using your own word fixes\./);
    expect($('#link-lang').textContent).toBe('Use the default words');
  });
  it('holds the strings back on a default word this device found not working', async () => {
    ($('#link-lang') as HTMLButtonElement).click();
    ($('#link-replace-yes') as HTMLButtonElement).click();
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain(`Marked as not working: lucky (${LANGUAGES.spanish.terms.lucky})`);
  });
  it('puts the player\'s own fix back on "Back to my settings"', async () => {
    ($('#shared-back') as HTMLButtonElement).click();
    await settle();
    expect(device().words).toEqual(fix);
    expect(pieces().join(' ')).toContain('afortunado');
  });
});
