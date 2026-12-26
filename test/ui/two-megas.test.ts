// @vitest-environment jsdom
/** Species with two Megas: no string can leave out one that has done only one, so the page says how to protect it first. */
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { $, boot, settle, tick } from './setup';

const t = (species: string) => ({ species, family: true, rules: [rule('great')] });
beforeAll(() => boot(`#s=${encodeState({ ...example(), targets: [t('mewtwo'), t('gengar')] })}`), 60_000);

describe('two Megas', () => {
  it('names only the species with two, with a search for those already Mega Evolved', () => {
    expect($('#two-megas').textContent).toMatch(/^First: have you ever Mega Evolved Mewtwo\? Paste this search, then favorite the ones it finds.*Mewtwo has two Megas/s);
    expect($('#two-megas').textContent).not.toContain('Gengar');
    expect($('#two-megas code').textContent).toBe('150&mega1,mega2,mega3,mega4');
  });
  it('points to a protection that is on', async () => {
    tick($<HTMLInputElement>('[data-guard="!favorite"]'), false);
    await settle();
    expect($('#two-megas').textContent).toContain('give the ones it finds a tag');
  });
  it('is gone when the Mega Evolved protection is off', async () => {
    tick($<HTMLInputElement>('[data-guard="mega0"]'), false);
    await settle();
    expect(document.querySelector('#two-megas')).toBeNull();
    expect($('#result').textContent).toContain('Not protected in this setup: Favorited and Ever Mega Evolved');
  });
});
