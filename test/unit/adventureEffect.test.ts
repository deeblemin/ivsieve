/** The Adventure Effect protection: on for everyone, in every string, and never the reason a keeper is safe. */
import { describe, expect, it } from 'vitest';
import { compile } from '../../src/engine';
import { plain } from '../../src/engine/levels';
import { dexInfo } from '../../src/data';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { LANGUAGES, translate } from '../../src/app/i18n';
import { decodeState, encodeState, example, guardsFor, migrate, rule } from '../../src/app/state';
import { wordsToAsk } from '../../src/app/wordCheck';

const OFF = ['!adventureeffect'];
const texts = (guardsOff: string[] = []) => {
  const st = { ...example(), guardsOff, targets: [{ species: 'dialga', family: false, rules: [rule('master')] }] };
  const out = optimize({ entries: plan(st).entries, guards: guardsFor(st), extraTerms: [], maxLen: 5000 })!;
  expect(out.check.ok).toBe(true);
  return out.result.pieces.map((p) => p.text);
};

describe('Adventure Effect protection', () => {
  it('is on by default, also in setups and links made before it existed', () => {
    expect(guardsFor(example())).toContain('!adventureeffect');
    expect(guardsFor(migrate({ ...example(), guardsOff: ['!shiny'] }))).toContain('!adventureeffect');
  });
  it('keeps out what has one, in every string, until it is switched off', () => {
    const mon = { ...plain(483, dexInfo(483), [5, 5, 5], 20), flags: new Set(['adventureeffect']) };
    const on = texts();
    for (const t of on) { expect(t.split('&')).toContain('!adventureeffect'); expect(compile(t)(mon)).toBe(false); }
    const off = texts(OFF);
    expect(off.join()).not.toContain('adventureeffect');
    expect(off.some((t) => compile(t)(mon)), 'the test can tell').toBe(true);
  });
  it('can be switched off on its own, and a link carries that', () => {
    const st = { ...example(), guardsOff: OFF };
    expect(guardsFor(st)).toContain('!@special');
    expect(decodeState(encodeState(st))!.guardsOff).toEqual(OFF);
  });
  it("is written with each language's own word, and asked about in the word check", () => {
    expect(translate('!adventureeffect', 'german')).toBe('!abenteuereffekt');
    for (const [code, l] of Object.entries(LANGUAGES)) expect(l.terms.adventureeffect, code).toBeTruthy();
    expect(wordsToAsk(example())).toContain('adventureeffect');
    expect(wordsToAsk({ ...example(), guardsOff: OFF })).not.toContain('adventureeffect');
  });
});
