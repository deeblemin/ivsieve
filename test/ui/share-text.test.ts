// @vitest-environment jsdom
/** What the page says a shared link holds matches what the link really holds. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { decodeState, encodeState, example, type State } from '../../src/app/state';

beforeAll(async () => { await boot(); }, 60_000);

describe('the share hint', () => {
  it('names what the link holds and what it leaves out', () => {
    const hint = $('#share').nextElementSibling!.textContent!;
    expect(hint).toMatch(/holds the species, options and game language, but not the setup's name, your word checks or the paste length/);
  });
  it('is true: game language and word fixes travel, the paste length does not, and a setup has no name in it', () => {
    const st: State = { ...example(), lang: 'spanish', words: { hp: 'ps' }, maxLen: 1234 };
    const back = decodeState(encodeState(st));
    expect(back.lang).toBe('spanish');
    expect(back.words).toEqual({ hp: 'ps' });
    expect(back.maxLen).not.toBe(1234);
    expect(Object.keys(st)).not.toContain('name'); // names live in the setup store, never in State
  });
  it('describes opening a link the way it works: saved at once only on a device with no setups', () => {
    const about = $('.link-about').textContent!;
    expect(about).toMatch(/no setups yet, it's saved as their setup right away/);
    expect(about).toMatch(/opens unsaved, and becomes a new setup \(“Shared: …”\) when they keep it or change anything/);
  });
});
