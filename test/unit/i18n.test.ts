import { describe, expect, it } from 'vitest';
import { CHECK_GUARDS, LANGUAGES, translate } from '../../src/app/i18n';
import { DEFAULT_GUARDS } from '../../src/engine';
import { GUARD_LABELS } from '../../src/app/state';
import { buildTransfer, type Entry } from '../../src/engine';

describe('search word translation', () => {
  it('has every word IV Sieve writes, in every language', () => {
    const words = new Set([...DEFAULT_GUARDS, ...GUARD_LABELS.flatMap(([t]) => t.split('&'))].map((g) => g.replace(/^!/, '').replace(/^@/, '')).filter((g) => g !== '#'));
    for (const w of ['age', 'cp', 'hp', 'attack', 'defense', 'kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea']) words.add(w);
    for (const [code, l] of Object.entries(LANGUAGES)) for (const w of words) expect(l.terms[w], `${code} ${w}`).toBeTruthy();
  });
  it('checks the same protections IV Sieve writes', () => {
    expect(CHECK_GUARDS).toEqual(DEFAULT_GUARDS);
  });
  it('leaves English as it is', () => {
    const s = '!shiny&!@special&!#&0-1attack,3-4defense,4hp&3*,4*&184,183&cp10-1500&hp50-&age0-6&!galar&#sieve';
    expect(translate(s, 'english')).toBe(s);
  });
  it('translates words, keeping symbols, numbers, stars and tags', () => {
    expect(translate('!shiny&!@special&0-1attack,4hp&3*,4*&184&cp-1500&age0-6&!galar&!#sieve', 'german'))
      .toBe('!schillernd&!@spezial&0-1angriffs-wert,4kp&3*,4*&184&wp-1500&alter0-6&!galar&!#sieve');
    expect(translate('!shadow&hp10-20&2-4defense', 'japanese')).toBe('!しゃどう&hp10-20&2-4ぼうぎょ');
  });
  it('refuses words it has no translation for', () => {
    expect(() => translate('!sparkly', 'german')).toThrow(/sparkly/);
  });
  it('translates a real IV Sieve string without leaving English behind', () => {
    const e: Entry = { label: 'x', scope: [184], keepers: [[0, 15, 15], [1, 15, 14], [0, 14, 15]] };
    const { pieces } = buildTransfer([e], { useStars: true, guards: DEFAULT_GUARDS, extraTerms: ['age0-6'], maxLen: 4999 });
    for (const code of Object.keys(LANGUAGES)) for (const p of pieces) expect(() => translate(p.text, code)).not.toThrow();
  });
});
