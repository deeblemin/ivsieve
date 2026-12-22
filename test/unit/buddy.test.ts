/** The "ever your buddy" protection: buddy0 finds only Pokémon that have never been a buddy. */
import { describe, expect, it } from 'vitest';
import { compile, DEFAULT_GUARDS, type Mon } from '../../src/engine';
import { translate } from '../../src/app/i18n';
import { example, guardsFor } from '../../src/app/state';
import { wordsToAsk } from '../../src/app/wordCheck';

const mon = (buddy?: number): Mon => ({ dex: 1, family: [1, 2, 3], iv: [0, 0, 0], cp: 10, hp: 10, flags: new Set(), tags: new Set(), ageDays: 400, region: 'kanto', ...(buddy === undefined ? {} : { buddy }) });

describe('buddy protection', () => {
  it('is on by default', () => {
    expect(DEFAULT_GUARDS).toContain('buddy0');
    expect(guardsFor(example())).toContain('buddy0');
  });
  it('keeps every Pokémon that is or was a buddy out of the default search', () => {
    const q = compile(DEFAULT_GUARDS.join('&'));
    expect(q(mon())).toBe(true);
    expect(q(mon(0))).toBe(true);
    for (const b of [1, 2, 3, 4, 5]) expect(q(mon(b)), `buddy level ${b}`).toBe(false);
  });
  it('reads buddy level ranges and their negation', () => {
    expect(compile('buddy2-5')(mon(3))).toBe(true);
    expect(compile('buddy2-5')(mon(1))).toBe(false);
    expect(compile('!buddy0')(mon(1))).toBe(true);
  });
  it('is translated with its level kept', () => {
    expect(translate('buddy0&!shiny', 'spanish')).toBe(`compañero0&!${translate('shiny', 'spanish')}`);
    expect(translate('!buddy1-5', 'german')).toBe('!kumpel1-5');
  });
  it('asks about the buddy word in the word check, unless switched off', () => {
    expect(wordsToAsk(example())).toContain('buddy');
    expect(wordsToAsk({ ...example(), guardsOff: ['buddy0'] })).not.toContain('buddy');
  });
});

describe('Mega protection', () => {
  const m = (mega?: number): Mon => ({ ...mon(), ...(mega === undefined ? {} : { mega }) });
  it('is on by default', () => expect(DEFAULT_GUARDS).toContain('!mega1-4'));
  it('keeps every Pokémon that was ever Mega Evolved out, and leaves the rest in', () => {
    const q = compile(DEFAULT_GUARDS.join('&'));
    expect(q(m())).toBe(true); // a species with no Mega
    expect(q(m(0))).toBe(true); // can Mega Evolve, never has
    for (const l of [1, 2, 3, 4]) expect(q(m(l)), `Mega Level ${l}`).toBe(false);
  });
  it('is translated with its level kept', () => {
    expect(translate('!mega1-4', 'french')).toBe('!méga1-4');
  });
  it('asks about the Mega word in the word check, unless switched off', () => {
    expect(wordsToAsk(example())).toContain('mega');
    expect(wordsToAsk({ ...example(), guardsOff: ['!mega1-4'] })).not.toContain('mega');
  });
});
