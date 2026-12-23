/** The "ever your buddy" protection: buddy0 finds only Pokémon that have never been a buddy. */
import { describe, expect, it } from 'vitest';
import { ALL_IVS, compile, DEFAULT_GUARDS, type Mon } from '../../src/engine';
import { plain } from '../../src/engine/levels';
import { dexInfo, MEGAS } from '../../src/data';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { translate } from '../../src/app/i18n';
import { example, guardsFor, rule } from '../../src/app/state';
import { wordsToAsk } from '../../src/app/wordCheck';

const mon = (buddy?: number): Mon => ({ dex: 1, family: [1, 2, 3], iv: [0, 0, 0], cp: 10, hp: 10, flags: new Set(), tags: new Set(), ageDays: 400, region: 'kanto', ...(buddy === undefined ? {} : { buddy }) });

describe('buddy protection', () => {
  it('is on by default', () => {
    expect(DEFAULT_GUARDS).toContain('buddy0');
    expect(guardsFor(example())).toContain('buddy0');
  });
  it('keeps every Pokémon that is or was a buddy out of the default search', () => {
    const q = compile(DEFAULT_GUARDS.filter((g) => g !== 'mega0').join('&')); // mega0 is written per species, see below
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

describe('Mega Levels', () => {
  it('can not be negated in the game, so the model refuses "!mega"', () => {
    expect(() => compile('!mega1')).toThrow(/unsupported/);
    expect(() => compile('!mega1-4')).toThrow(/unsupported/);
  });
});

describe('Mega Evolved protection', () => {
  const run = (targets: { species: string; family?: boolean }[], over = {}) => {
    const st = { ...example(), ...over, targets: targets.map((t) => ({ species: t.species, family: t.family ?? true, rules: [rule('great')] })) };
    const out = optimize({ entries: plan(st).entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: 5000 })!;
    expect(out.check.ok, out.check.failures.join()).toBe(true);
    expect(out.check.blind).toEqual([]);
    return { texts: out.result.pieces.map((p) => p.text), left: out.check.leftoverShare };
  };
  /** Whether any string selects this Pokémon at some IVs and level: `mega` undefined means it can't Mega Evolve. */
  const taken = (texts: string[], dex: number, region: string, mega: number | number[] | undefined, flags: string[] = []) => {
    const info = dexInfo(dex), preds = texts.map((t) => compile(t));
    return ALL_IVS.some((iv) => [20, 35, 50].some((L) => {
      const { mega: _, ...m } = plain(dex, info, iv, L, { region });
      return preds.some((p) => p({ ...m, flags: new Set(flags), ...(mega === undefined ? {} : { mega: [mega].flat() }) }));
    }));
  };
  it('is on by default and reads levels as the game does', () => {
    expect(DEFAULT_GUARDS).toContain('mega0');
    expect(guardsFor(example())).toContain('mega0');
    const q = compile('mega0');
    expect(q({ ...mon(), mega: [0] })).toBe(true);
    expect(q({ ...mon(), mega: [1] })).toBe(false);
    expect(q(mon())).toBe(false); // no Mega at all
    expect(q({ ...mon(), mega: [0], flags: new Set(['shadow']) })).toBe(false); // device test, Dec 2026
  });
  it('never selects one that was Mega Evolved, and still sorts the rest', () => {
    const { texts } = run([{ species: 'gengar' }]);
    for (const t of texts) expect(t).toContain('&!94,mega0');
    for (const lvl of [1, 2, 3, 4]) expect(taken(texts, 94, 'kanto', lvl), `Mega Level ${lvl}`).toBe(false);
    expect(taken(texts, 94, 'kanto', 0)).toBe(true);
    expect(taken(texts, 92, 'kanto', undefined)).toBe(true); // Gastly has no Mega
  });
  it('covers every Mega species sharing a paste, and no other', () => {
    const { texts } = run([{ species: 'gengar' }, { species: 'azumarill' }, { species: 'blastoise' }]);
    expect(texts.every((t) => !/!(184|183|92|7),mega0/.test(t))).toBe(true);
    for (const d of [94, 9]) { expect(taken(texts, d, 'kanto', 2)).toBe(false); expect(taken(texts, d, 'kanto', 0)).toBe(true); }
  });
  it("can't leave out one that has done only one of two Megas, as in the game", () => {
    const { texts } = run([{ species: 'mewtwo' }]);
    expect(taken(texts, 150, 'kanto', [0, 2])).toBe(true); // the page warns about these
    expect(taken(texts, 150, 'kanto', [1, 2])).toBe(false);
  });
  it('is left out of strings without a Mega species, and when switched off', () => {
    expect(run([{ species: 'azumarill' }]).texts.join()).not.toContain('mega');
    expect(run([{ species: 'gengar' }], { guardsOff: ['mega0'] }).texts.join()).not.toContain('mega');
  });
  it('still sorts regional forms, which have no Mega', () => {
    const { texts } = run([{ species: 'slowbro_galarian' }]);
    expect(taken(texts, 80, 'galar', undefined)).toBe(true);
    expect(taken(texts, 80, 'kanto', 0)).toBe(false);
    const both = run([{ species: 'slowbro_galarian' }, { species: 'slowbro' }]).texts;
    expect(taken(both, 80, 'galar', undefined)).toBe(true);
    expect(taken(both, 80, 'kanto', 0)).toBe(true);
    expect(taken(both, 80, 'kanto', 3)).toBe(false);
  });
  it('still sorts Shadow ones when the player turns that protection off', () => {
    const { texts } = run([{ species: 'gengar' }], { guardsOff: ['!shadow'] });
    expect(taken(texts, 94, 'kanto', undefined, ['shadow'])).toBe(true);
    expect(taken(texts, 94, 'kanto', 1)).toBe(false);
    expect(taken(run([{ species: 'gengar' }]).texts, 94, 'kanto', undefined, ['shadow'])).toBe(false);
  });
  it('is translated, and a wrong word selects nothing rather than too much', () => {
    expect(translate('!94,mega0', 'french')).toBe('!94,méga0');
    expect(wordsToAsk(example(), ['mega'])).toContain('mega');
    expect(wordsToAsk(example())).not.toContain('mega');
  });
  it('fits every species with a Mega', () => {
    for (const s of MEGAS) expect(dexInfo(s.dex).megas, s.id).toBeTruthy();
  });
});
