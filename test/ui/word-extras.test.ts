// @vitest-environment jsdom
/** Words the setup doesn't use are offered, closed, to players who'd like to check every word. They never hold back strings. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick, openWords } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { WORD_INFO, answer, wordsToAsk, type WordStore } from '../../src/app/wordCheck';

const mine: State = { ...example(), lang: 'german', words: {} };
const asked = wordsToAsk(mine);
const extra = Object.keys(WORD_INFO).filter((w) => !asked.includes(w));

beforeAll(async () => {
  let st: WordStore = {};
  for (const w of asked) st = answer(st, 'german', w, 'ok', {});
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-words', JSON.stringify(st));
  await boot();
}, 60_000);

describe('a language nobody else has checked', () => {
  it('says so calmly once this device has checked every word, with a way to report them', () => {
    const opts = $('#opts').textContent!;
    expect(opts).not.toContain('Check every word before you transfer anything');
    expect(opts).toMatch(/You've checked these \S+ words in your game\. The site doesn't list them as confirmed yet\. Report that they work so others can rely on them too\./);
  });
});

describe('words the setup does not use', () => {
  it('are offered in a closed section at the end', async () => {
    expect(extra).toEqual(expect.arrayContaining(['male', 'female', 'xs', 'xl']));
    await openWords();
    const box = $<HTMLDetailsElement>('#extra-words');
    expect(box.open).toBe(false);
    expect(box.querySelector('summary')!.textContent).toBe(`Help check the rest (${extra.length} more)`);
    expect($$('#extra-words [data-wrow]').map((r) => r.dataset.wrow)).toEqual(Object.keys(WORD_INFO).filter((w) => extra.includes(w)));
  });
  it('never hold back strings, even when marked wrong, and are reported when checked', async () => {
    expect(pieces().length).toBeGreaterThan(0);
    tick($<HTMLInputElement>('[data-wans="male"][value="ok"]'), true);
    tick($<HTMLInputElement>('[data-wans="xl"][value="wrong"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    const body = decodeURIComponent(new URL($<HTMLAnchorElement>('#report-works').href).searchParams.get('body')!);
    expect(body).toContain("Also checked, though my setup doesn't use them:\n- male: ");
    expect(body).not.toContain('- xl:');
  });
});
