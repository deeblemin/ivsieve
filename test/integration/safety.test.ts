import { describe, expect, it } from 'vitest';
import { buildTransfer, compile, DEFAULT_GUARDS, keepers, topKeepers, functionalHundos, bestStats, ALL_IVS, verify, cpOf, type Entry, type KeeperSpec, type Mon } from '../../src/engine';
import { SPECIES, dexInfo, familyDex, formTerms, formBases } from '../../src/data';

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

// deterministic PRNG so failures reproduce
// These property tests take 1-2 minutes locally and several times that on shared CI machines with coverage on.
const SLOW = process.env.CI ? 600_000 : 180_000;
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

function randomSpec(base: { atk: number; def: number; hp: number }): KeeperSpec {
  const cap = pick([500, 1500, 2500, null]);
  const maxLevel = pick([40, 50] as const);
  const spec: KeeperSpec = { cap, maxLevel, bestBuddy: rand() < 0.5 };
  const stats = ALL_IVS.map((iv) => bestStats(base, iv, cap, maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!stats.length) return spec;
  const q = (k: 'atk' | 'def' | 'hp' | 'product', p: number) => { const v = stats.map((s) => s[k]).sort((a, b) => a - b); return v[Math.floor(v.length * p)]; };
  const mode = rand();
  if (mode < 0.6) {
    if (rand() < 0.4) spec.atk = { min: q('atk', rand() * 0.8) };
    spec.def = { min: q('def', 0.5 + rand() * 0.48) };
    spec.hp = { min: q('hp', 0.5 + rand() * 0.48) };
  } else if (mode < 0.8) {
    spec.product = { min: q('product', 0.9 + rand() * 0.099) };
  } else {
    spec.atk = { max: q('atk', 0.1 + rand() * 0.3) };
    spec.hp = { min: q('hp', 0.6 + rand() * 0.35) };
  }
  return spec;
}

describe('zero false negatives (property test)', () => {
  const released = SPECIES.filter((s) => s.base.atk > 0);
  it('never selects a keeper, across random species, specs and options', () => {
    let leftover = 0, runs = 0;
    for (let i = 0; i < 150; i++) {
      const s = pick(released);
      const spec = randomSpec(s.base);
      const family = rand() < 0.5;
      const scope = family ? familyDex(s) : [s.dex];
      const entry: Entry = { label: s.id, scope, formTerms: formTerms(s, scope), keepers: keepers(s.base, spec) };
      const opts = { useStars: rand() < 0.5, guards: rand() < 0.5 ? DEFAULT_GUARDS : [], extraTerms: [], maxLen: pick([60, 150, 400, 4999, 20000]), formBases: rand() < 0.7 ? formBases : undefined };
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

  it('handles several targets, including the same species in two leagues', () => {
    for (let i = 0; i < 40; i++) {
      const entries: Entry[] = [];
      const n = 2 + Math.floor(rand() * 3);
      const first = pick(released);
      for (let j = 0; j < n; j++) {
        const s = j === 1 ? first : pick(released);
        const scope = rand() < 0.5 ? familyDex(s) : [s.dex];
        entries.push({ label: `${s.id}#${j}`, scope, formTerms: rand() < 0.7 ? formTerms(s, scope) : [], keepers: keepers(s.base, randomSpec(s.base)) });
      }
      const opts = { useStars: rand() < 0.5, guards: DEFAULT_GUARDS, extraTerms: [], maxLen: pick([200, 4500, 20000]), formBases };
      const res = buildTransfer(entries, opts);
      const v = verify(entries, res.pieces, dexInfo);
      expect(v.failures).toEqual([]);
    }
  }, SLOW);

  it('pins regional forms with region terms', () => {
    const g = SPECIES.find((x) => x.id === 'stunfisk_galarian')!;
    const r = SPECIES.find((x) => x.id === 'stunfisk')!;
    expect(formTerms(g, [618])).toEqual(['galar']);
    expect(formTerms(r, [618])).toEqual(['!galar']);
    const spec = { cap: 1500, maxLevel: 50 as const, bestBuddy: true, def: { min: 150 } };
    for (const [s, other] of [[g, r], [r, g]]) {
      const entry: Entry = { label: s.id, scope: [618], formTerms: formTerms(s, [618]), keepers: keepers(s.base, spec) };
      const res = buildTransfer([entry], { useStars: false, guards: [], extraTerms: [], maxLen: 4999 });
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
    const res = buildTransfer([entry], { useStars: false, guards: [], extraTerms: [], maxLen: 4500 });
    expect(verify([entry], res.pieces, dexInfo).ok).toBe(true);
    const broken = res.pieces[0].text.split('&').slice(0, -1).join('&');
    expect(verify([entry], [{ text: broken, note: '' }], dexInfo).ok).toBe(false);
  });
});

describe('background', () => {
  it('one !background protects location and special backgrounds', async () => {
    const { compile } = await import('../../src/engine');
    const { mon } = await import('../helpers');
    const p = compile('!background');
    for (const f of ['background', 'locationbackground', 'specialbackground']) expect(p(mon([0, 0, 0], { flags: new Set([f]) }))).toBe(false);
    expect(p(mon([0, 0, 0]))).toBe(true);
  });
});
