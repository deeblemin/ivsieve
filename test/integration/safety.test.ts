import { describe, expect, it } from 'vitest';
import { buildTransfer, compile, DEFAULT_GUARDS, keepers, topKeepers, functionalHundos, bestStats, ALL_IVS, verify, cpOf, type Entry, type KeeperSpec, type Mon } from '../../src/engine';
import { SPECIES, dexInfo, lineDex, formTerms } from '../../src/data';
import { SLOW, randomTools } from './random';

const mon = (iv: [number, number, number], extra: Partial<Mon> = {}): Mon => ({
  dex: 184, family: [183, 184, 298], iv, cp: 500, hp: 100, flags: new Set(), tags: new Set(), ageDays: 0, region: 'johto', ...extra,
});

describe('formulas', () => {
  const get = (id: string) => SPECIES.find((s) => s.id === id)!;
  it('matches known CP values', () => {
    expect(cpOf(get('mewtwo').base, [15, 15, 15], 40)).toBe(4178);
    expect(cpOf(get('mewtwo').base, [15, 15, 15], 50)).toBe(4724);
    expect(cpOf(get('medicham').base, [15, 15, 15], 40)).toBe(1431);
  });
  it('finds the highest level under the cap', () => {
    const s = bestStats(get('azumarill').base, [0, 15, 15], 1500, 50)!;
    expect(s.cp).toBeLessThanOrEqual(1500);
    expect(cpOf(get('azumarill').base, [0, 15, 15], s.level + 0.5)).toBeGreaterThan(1500);
  });
});

describe('collector and ranking keepers', () => {
  const get = (id: string) => SPECIES.find((s) => s.id === id)!;
  it('top N keeps at least N, ranked by product or bulk', () => {
    const b = get('azumarill').base;
    const top = topKeepers(b, 1500, 50, false, 100, 'product');
    expect(top.length).toBeGreaterThanOrEqual(100);
    expect(top.length).toBeLessThan(110);
    const bulk = topKeepers(b, 1500, 50, false, 1, 'bulk');
    expect(bulk.length).toBeGreaterThanOrEqual(1);
    const withBB = topKeepers(b, 1500, 50, true, 100, 'product');
    expect(withBB.length).toBeGreaterThanOrEqual(top.length);
  });
  it('functional hundos share the hundo HP and never include lower attack or defense', () => {
    const b = get('ivysaur').base;
    const fh = functionalHundos(b, 50);
    expect(fh.map((iv) => iv.join('/'))).toContain('15/15/14');
    for (const iv of fh) expect(iv[0] === 15 && iv[1] === 15).toBe(true);
  });
});

describe('search model', () => {
  it('OR binds tighter than AND', () => {
    const q = compile('4attack,4defense&4hp');
    expect(q(mon([15, 0, 15]))).toBe(true);
    expect(q(mon([15, 0, 0]))).toBe(false);
    expect(q(mon([0, 15, 15]))).toBe(true);
  });
  it('handles negated ranges, stars, cp ranges, tags and flags', () => {
    expect(() => compile('!0-1attack')).toThrow(/unsupported/);
    expect(() => compile('3-4*')).toThrow(/unsupported/);
    expect(() => compile('!0attack')).toThrow(/unsupported/);
    expect(compile('2-4attack')(mon([6, 0, 0]))).toBe(true);
    expect(compile('0-1attack,4attack')(mon([15, 0, 0]))).toBe(true);
    expect(compile('0-1attack,4attack')(mon([11, 0, 0]))).toBe(false);
    expect(compile('3*,4*')(mon([15, 15, 10]))).toBe(true);
    expect(compile('cp10-')(mon([0, 0, 0]))).toBe(true);
    expect(compile('cp-400')(mon([0, 0, 0]))).toBe(false);
    expect(compile('184&!#&!shiny')(mon([0, 0, 0], { tags: new Set(['keep']) }))).toBe(false);
    expect(compile('183,184&!shiny')(mon([0, 0, 0], { flags: new Set(['shiny']) }))).toBe(false);
  });
});

const { rand, pick, randomSpec } = randomTools(12345);

describe('zero false negatives (property test)', () => {
  const released = SPECIES.filter((s) => s.base.atk > 0);
  it('never selects a keeper, across random species, specs and options', () => {
    let leftover = 0, runs = 0;
    for (let i = 0; i < 150; i++) {
      const s = pick(released);
      const spec = randomSpec(s.base);
      const family = rand() < 0.5;
      const scope = family ? lineDex(s) : [s.dex];
      const entry: Entry = { label: s.id, scope, formTerms: formTerms(s, scope), keepers: keepers(s.base, spec) };
      const opts = { useStars: rand() < 0.5, guards: rand() < 0.5 ? DEFAULT_GUARDS : [], extraTerms: [], maxLen: pick([60, 150, 400, 4999, 20000]), infoOf: dexInfo, refine: rand() < 0.7 };
      const res = buildTransfer([entry], opts);
      for (const p of res.pieces) {
        expect(p.text.length).toBeLessThanOrEqual(opts.maxLen);
        expect(p.text).not.toMatch(/!\d(-\d)?(attack|defense|hp)|\d-\d\*/);
      }
      const v = verify([entry], res.pieces, dexInfo);
      expect(v.failures, `${s.id} ${JSON.stringify(spec)} ${JSON.stringify(opts)}`).toEqual([]);
      if (entry.keepers.length) { leftover += v.leftoverShare; runs++; }
    }
    console.log(`mean leftover ${(100 * leftover / runs).toFixed(1)}% over ${runs} runs`);
  }, SLOW);

  it('pins regional forms with region terms', () => {
    const g = SPECIES.find((x) => x.id === 'stunfisk_galarian')!;
    const r = SPECIES.find((x) => x.id === 'stunfisk')!;
    expect(formTerms(g, [618])).toEqual(['galar']);
    expect(formTerms(r, [618])).toEqual(['!galar']);
    const spec = { cap: 1500, maxLevel: 50 as const, bestBuddy: true, def: { min: 150 } };
    for (const [s, other] of [[g, r], [r, g]]) {
      const entry: Entry = { label: s.id, scope: [618], formTerms: formTerms(s, [618]), keepers: keepers(s.base, spec) };
      const res = buildTransfer([entry], { useStars: false, guards: [], extraTerms: [], maxLen: 4999, infoOf: dexInfo, refine: false });
      expect(res.pieces[0].text).toContain(s === g ? '618&galar' : '618&!galar');
      expect(verify([entry], res.pieces, dexInfo).failures).toEqual([]);
      // the other form is never selected
      const q = compile(res.pieces[0].text);
      expect(q(mon([0, 0, 0], { dex: 618, family: [618], region: s === g ? 'unova' : 'galar' }))).toBe(false);
      void other;
    }
  });

  it('the verifier catches an unsafe string (dropping a group)', () => {
    const s = SPECIES.find((x) => x.id === 'azumarill')!;
    const entry: Entry = { label: 'azu', scope: [184], keepers: keepers(s.base, { cap: 1500, maxLevel: 50, bestBuddy: false, def: { min: 133 }, hp: { min: 190 } }) };
    const res = buildTransfer([entry], { useStars: false, guards: [], extraTerms: [], maxLen: 4500, infoOf: dexInfo, refine: false });
    expect(verify([entry], res.pieces, dexInfo).ok).toBe(true);
    const broken = res.pieces[0].text.split('&').slice(0, -1).join('&');
    expect(verify([entry], [{ text: broken, note: '' }], dexInfo).ok).toBe(false);
  });
});

describe('backgrounds', () => {
  it('the background protection names every kind of background', async () => {
    const { GUARD_LABELS } = await import('../../src/app/state');
    const g = GUARD_LABELS.find(([, l]) => /background/i.test(l))![0];
    expect(g).toBe('!background&!specialbackground&!locationbackground');
    expect(GUARD_LABELS.filter(([, l]) => /background/i.test(l))).toHaveLength(1);
  });
});
