/** The "above level 40" protection: candyxl finds what was powered up or caught past level 40 (a best buddy's extra level aside). */
import { describe, expect, it } from 'vitest';
import { ALL_IVS, compile, DEFAULT_GUARDS } from '../../src/engine';
import { plain, selectedLevels } from '../../src/engine/levels';
import { ALL_LEVELS } from '../../src/engine/cpm';
import { dexInfo } from '../../src/data';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { LANGUAGES, translate } from '../../src/app/i18n';
import { decodeState, encodeState, example, guardsFor, migrate, rule } from '../../src/app/state';
import { wordsToAsk } from '../../src/app/wordCheck';

const at = (level?: number) => ({ ...plain(1, dexInfo(1), [0, 0, 0], level ?? 20), ...(level === undefined ? {} : { level }) });
const run = (guardsOff: string[] = []) => {
  const st = { ...example(), guardsOff, targets: [{ species: 'azumarill', family: false, rules: [rule('great')] }] };
  const { entries } = plan(st);
  const out = optimize({ entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: 5000 })!;
  return { out, entries, texts: out.result.pieces.map((p) => p.text) };
};

describe('above level 40 protection', () => {
  it('is on by default, also in setups and links made before it existed', () => {
    expect(DEFAULT_GUARDS).toContain('!candyxl');
    expect(guardsFor(example())).toContain('!candyxl');
    expect(guardsFor(migrate({ ...example(), guardsOff: ['!shiny'] }))).toContain('!candyxl');
  });
  it('can be switched off, and a link carries that', () => {
    const st = { ...example(), guardsOff: ['!candyxl'] };
    expect(guardsFor(st)).not.toContain('!candyxl');
    expect(decodeState(encodeState(st))!.guardsOff).toEqual(['!candyxl']);
    for (const t of run(['!candyxl']).texts) expect(t).not.toContain('candyxl');
  });
  it('is in every string, and keeps out what is above level 40 whatever its IVs', () => {
    const { texts } = run(), info = dexInfo(184), high = ALL_LEVELS.filter((L) => L > 41);
    for (const t of texts) expect(t.split('&')).toContain('!candyxl');
    for (const iv of ALL_IVS) expect(selectedLevels(texts, 184, info, iv, info.base, { region: info.native }, high)).toEqual([]);
    const off = run(['!candyxl']).texts;
    expect(ALL_IVS.some((iv) => selectedLevels(off, 184, info, iv, info.base, { region: info.native }, high).length > 0), 'the test can tell').toBe(true);
  });
  it('does not count on it at 40.5 and 41, which a level 39.5 or 40 best buddy shows', () => {
    const q = compile('!candyxl');
    for (const L of [1, 40, 40.5, 41]) expect(q(at(L)), `level ${L}`).toBe(true);
    for (const L of [41.5, 45, 50, 51]) expect(q(at(L)), `level ${L}`).toBe(false);
  });
  it('is never what keeps a keeper safe: the safety check gives no level, so the term hides nothing there', () => {
    expect(plain(184, dexInfo(184), [0, 15, 15], 45)).not.toHaveProperty('level');
    expect(compile('!candyxl')(at())).toBe(true);
    expect(run().out.check.ok).toBe(true);
  });
  it("is written with each language's own word, and asked about in the word check", () => {
    expect(translate('!candyxl', 'german')).toBe('!bonbonxl');
    expect(translate('!candyxl', 'spanish')).toBe('!caramelo++');
    for (const [code, l] of Object.entries(LANGUAGES)) expect(l.terms.candyxl, code).toBeTruthy();
    expect(wordsToAsk(example())).toContain('candyxl');
    expect(wordsToAsk({ ...example(), guardsOff: ['!candyxl'] })).not.toContain('candyxl');
  });
});
