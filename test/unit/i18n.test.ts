import { describe, expect, it } from 'vitest';
import { CHECK_GUARDS, LANGUAGES, WORD_LIST, keepTokens, langSig, translate, translateWith, usableLang, wordsFor } from '../../src/app/i18n';
import { attempt, canary, optimize, type OptimizeInput } from '../../src/app/optimize';
import { DEFAULT_GUARDS } from '../../src/engine';
import { GUARD_LABELS, example, guardsFor, migrate, rule } from '../../src/app/state';
import { plan } from '../../src/app/plan';
import { buildTransfer, type Entry } from '../../src/engine';

describe('search word translation', () => {
  it('has every word IV Sieve writes, in every language', () => {
    const words = new Set([...DEFAULT_GUARDS, ...GUARD_LABELS.flatMap(([t]) => t.split('&'))].map((g) => g.replace(/^!/, '').replace(/^@/, '').replace(/\d+$/, '')).filter((g) => g !== '#'));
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

describe('strings in another game language', () => {
  const e: Entry = { label: 'Azumarill', scope: [183, 184, 298], keepers: [[0, 15, 15], [1, 15, 14], [0, 14, 15], [2, 13, 15], [0, 15, 13]] };
  const base: OptimizeInput = { entries: [e], guards: DEFAULT_GUARDS, userTerms: [], extraTerms: ['age0-6'], maxLen: 300 };

  it('sizes pastes by their translated length, so every translated paste fits', () => {
    for (const code of ['spanish', 'german', 'russian', 'brazilianportuguese']) {
      const words = wordsFor(code);
      const o = optimize({ ...base, words })!;
      expect(o.check.ok, code).toBe(true);
      for (const p of o.result.pieces) expect(translateWith(p.text, words).length, code).toBeLessThanOrEqual(300);
    }
  });
  it('still builds the English strings unchanged without words', () => {
    expect(optimize(base)!.result.pieces.map((p) => p.text)).toEqual(optimize({ ...base, words: undefined })!.result.pieces.map((p) => p.text));
  });
  it('never offers a paste over the limit: one that cannot fit is left out, with a warning', () => {
    const words = wordsFor('spanish');
    const fits = translateWith([...DEFAULT_GUARDS].join('&'), words).length;
    for (const maxLen of [230, fits]) {
      const o = attempt({ ...base, maxLen, words }, { useStars: true, perDex: false });
      for (const p of o.result.pieces) expect(translateWith(p.text, words).length).toBeLessThanOrEqual(maxLen);
      if (maxLen === fits) expect(o.result.warnings.join(' ')).toMatch(/even after splitting/);
    }
  });
  it('fills a translated paste right up to the limit in one build, and measures it exactly', () => {
    const st = { ...example(), targets: [{ species: 'swampert_mega', family: true, rules: [rule('great'), { ...rule('master'), mode: 'stats' as const }] }, { species: 'marill', family: true, rules: [rule('great')] }] };
    const words = wordsFor('spanish');
    for (const maxLen of [3000, 5000, 10000]) {
      const inp: OptimizeInput = { entries: plan(st).entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen, words };
      const o = optimize(inp)!;
      expect(o.check.ok).toBe(true);
      for (const p of o.result.pieces) expect(translateWith(p.text, words).length).toBeLessThanOrEqual(maxLen);
    }
    // what lets the builder add sizes up: a string's size is that of its parts
    const [a, b] = ['cp10-200,!184', 'hp33&0-1attack'], size = (t: string) => translateWith(t, words).length;
    expect(size(`${a},${b}`)).toBe(size(a) + 1 + size(b));
  });
  it('keeps terms the player typed exactly as typed', () => {
    const keep = keepTokens(['!traded', '!#pvp']);
    expect(translateWith('!shiny&!traded&!#pvp', wordsFor('spanish'), keep)).toBe('!variocolor&!traded&!#pvp');
    expect(() => translateWith('!traded', wordsFor('spanish'))).toThrow(/traded/);
  });
  it('applies the player\'s corrections, ignoring blanks and unknown words', () => {
    const w = wordsFor('spanish', { hp: ' PS ', shiny: '  ', sparkly: 'x' });
    expect(w.hp).toBe('ps');
    expect(w.shiny).toBe('variocolor');
    expect(w).not.toHaveProperty('sparkly');
  });
  it('asks for confirmation again when the language or a word changes', () => {
    expect(langSig('spanish')).toBe(langSig('spanish', { hp: 'puntos de salud' }));
    expect(langSig('spanish', { hp: 'ps' })).not.toBe(langSig('spanish'));
    expect(langSig('latinamericanspanish')).not.toBe(langSig('spanish'));
  });
  it('only offers languages whose words can be typed', () => {
    expect(usableLang('spanish')).toBe('spanish');
    expect(usableLang('thai')).toBe('english');
    expect(usableLang('klingon')).toBe('english');
  });
  it('writes the paste test in the game language at the exact length', () => {
    const w = wordsFor('spanish');
    for (const n of [40, 4999, 20000]) {
      const c = canary(n, w.cp, w.hp);
      expect(c).toHaveLength(n);
      expect(c.endsWith(',pc99999,puntos de salud1-')).toBe(true);
    }
  });
  it('saves only sensible language settings', () => {
    const st = migrate({ lang: 'Spanish!', words: { hp: '  PS ', '<b>': 'x', shiny: 3, cp: '' } });
    expect(st.lang).toBe('english');
    expect(st.words).toEqual({ hp: 'ps' });
    expect(migrate({}).lang).toBe('english');
    expect(migrate({}).words).toEqual({});
  });
  it('lists every word the player can correct', () => {
    for (const [code, l] of Object.entries(LANGUAGES)) for (const [w] of WORD_LIST) expect(l.terms[w], `${code} ${w}`).toBeTruthy();
  });
});
