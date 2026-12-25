/** Where one IV stands, as the page's IV check says it, counted again the slow way over all 4,096. */
import { describe, expect, it } from 'vitest';
import { bestStats, ALL_IVS } from '../../src/engine/stats';
import type { IV } from '../../src/engine/types';
import { byId, ivReport, keptForOthers, plan } from '../../src/app/plan';
import { example, rule, type Rule, type State } from '../../src/app/state';

const CAP = { little: 500, great: 1500, ultra: 2500, master: null } as const;
const azu = byId.get('azumarill')!;
const top = (over: Partial<Rule> = {}): Rule => ({ ...rule('great'), bestBuddy: false, ...over });
const SOME: IV[] = [[0, 15, 15], [15, 15, 15], [0, 0, 0], [15, 0, 0], [4, 13, 9], [8, 15, 15], [2, 14, 11], [11, 3, 7]];
const EPS = 1e-9;
/** The stats of every IV at a level limit, and an IV's place among those that may be ranked. */
const at = (id: string, r: Rule, iv: IV, L: number, by: string, ok: (b: NonNullable<ReturnType<typeof bestStats>>) => boolean = () => true) => {
  const base = byId.get(id)!.base, val = (b: NonNullable<ReturnType<typeof bestStats>>) => (by === 'bulk' ? b.def * b.hp : b.product);
  const all = ALL_IVS.map((x) => bestStats(base, x, CAP[r.league], L)).filter((b) => b !== null).filter(ok), me = bestStats(base, iv, CAP[r.league], L)!;
  return { rank: 1 + all.filter((b) => val(b) > val(me) + EPS).length, of: all.length, me };
};

describe('the rank of an IV', () => {
  it.each([
    ['azumarill', top()], ['azumarill', top({ rankBy: 'bulk' })], ['azumarill', top({ league: 'ultra', maxLevel: 40 })], ['medicham', top({ rankBy: 'bulk', maxLevel: 40 })],
    ['registeel', top({ league: 'little' })], ['dialga', top({ league: 'master' })],
  ])('is one more than how many are better: %s', (id, r) => {
    for (const iv of SOME) {
      const { rank, of, me } = at(id, r, iv, r.maxLevel, r.rankBy), [got] = ivReport(byId.get(id)!, [r], iv);
      expect(got, `${iv}`).toEqual({
        league: { little: 'Little', great: 'Great', ultra: 'Ultra', master: 'Master' }[r.league], by: r.rankBy, rank, of, cp: me.cp, level: me.level,
        ...(r.rankBy === 'bulk' ? { plain: at(id, r, iv, r.maxLevel, 'product').rank } : {}),
      });
    }
  });
  it('counts only the ones reaching a minimum Attack and CP, and says which is missed', () => {
    const r = top({ topAtkMin: '92', cpMin: '1490' }), kinds = new Set<string>();
    for (const iv of ALL_IVS.filter((_, i) => i % 37 === 0)) {
      const [got] = ivReport(azu, [r], iv), { rank, of, me } = at('azumarill', r, iv, 50, 'product', (b) => b.atk >= 92 && b.cp >= 1490);
      const kind = me.atk < 92 - 0.005 ? 'atk' : me.atk < 92 ? 'edge' : me.cp < 1490 ? 'cp' : 'in';
      kinds.add(kind);
      if (kind === 'atk') expect(got).toEqual({ league: 'Great', by: 'product', rank: 0, of: 0, cp: me.cp, level: me.level, shortAtk: { atk: me.atk, min: 92 } });
      if (kind === 'cp') expect(got).toEqual({ league: 'Great', by: 'product', rank: 0, of: 0, cp: me.cp, level: me.level, shortCp: { cp: me.cp, min: 1490 } });
      if (kind === 'in') expect(got).toEqual({ league: 'Great', by: 'product', rank, of, cp: me.cp, level: me.level, amongAtk: 92, amongCp: 1490, plain: at('azumarill', r, iv, 50, 'product').rank });
    }
    expect([...kinds].filter((k) => k !== 'edge').sort()).toEqual(['atk', 'cp', 'in']);
  });
  it('says each minimum on its own, one exactly reached being enough', () => {
    const iv: IV = [0, 15, 15], { me } = at('azumarill', top(), iv, 50, 'product');
    const [cp] = ivReport(azu, [top({ cpMin: String(me.cp) })], iv), [over] = ivReport(azu, [top({ cpMin: String(me.cp + 1) })], iv);
    expect(cp).toMatchObject({ rank: 1, amongCp: me.cp, plain: 1 });
    expect(cp).not.toHaveProperty('amongAtk');
    expect(over).toMatchObject({ rank: 0, shortCp: { cp: me.cp, min: me.cp + 1 } });
    const [atk] = ivReport(azu, [top({ topAtkMin: '90' })], [8, 15, 15]);
    expect(atk).toMatchObject({ amongAtk: 90, plain: at('azumarill', top(), [8, 15, 15], 50, 'product').rank });
    expect(atk).not.toHaveProperty('amongCp');
  });
  it('goes by stat product, with no minimum, where a spread is a list of limits', () => {
    const typed = { topAtkMin: '99', cpMin: '1499', rankBy: 'bulk' as const };
    for (const iv of SOME) expect(ivReport(azu, [top({ mode: 'stats', ...typed })], iv)).toEqual(ivReport(azu, [top()], iv));
  });
  it('is none where even level 1 is over the cap', () => {
    const over = [...byId.values()].find((s) => bestStats({ ...s.base, atk: s.base.atk * 40 }, [15, 15, 15], 500, 50) === null)!;
    expect(ivReport({ ...over, id: 'made_up', base: { ...over.base, atk: over.base.atk * 40 } }, [top({ league: 'little' })], [15, 15, 15])).toEqual([{ league: 'Little', by: 'product', rank: 0, of: 0, cp: 0, level: 0 }]);
  });
  it('says where a best buddy stands only when the spread allows for one and it gains a level', () => {
    const gains = SOME.filter((iv) => at('azumarill', top(), iv, 51, 'product').me.level > at('azumarill', top(), iv, 50, 'product').me.level);
    expect(gains.length).toBeGreaterThan(0);
    const mew = byId.get('mewtwo')!;
    expect(ivReport(mew, [top({ bestBuddy: true })], [15, 15, 15])[0]).not.toHaveProperty('buddy'); // held by the cap long before
    for (const iv of gains) {
      const { rank, me } = at('azumarill', top(), iv, 51, 'product'), [got] = ivReport(azu, [top({ bestBuddy: true })], iv), [without] = ivReport(azu, [top()], iv);
      expect(got).toEqual({ ...without, buddy: { rank, cp: me.cp, level: me.level } });
      expect(without).not.toHaveProperty('buddy');
    }
  });
});

describe('an IV a string keeps for another card', () => {
  const st: State = { ...example(), targets: ['umbreon', 'espeon', 'azumarill'].map((species) => ({ species, family: true, rules: [rule('great')] })) };
  const { entries, owners } = plan(st);
  const keeps = (i: number) => new Set(entries.filter((_, j) => owners[j] === i).flatMap((e) => e.keepers.map((k) => k.join('/'))));
  const [umb, esp, azus] = [0, 1, 2].map(keeps);
  it('is said for the ones both cards sort, with what it is kept for, and never for another line', () => {
    const seen = { other: 0, both: 0, none: 0, far: 0 };
    for (const iv of ALL_IVS) {
      const k = iv.join('/'), got = keptForOthers(st, 0, iv);
      if (esp.has(k) && !umb.has(k)) { seen.other++; expect(got, k).toEqual([{ what: expect.stringMatching(/^Espeon, .+/), names: ['Eevee'] }]); } else expect(got, k).toEqual([]);
      if (esp.has(k) && umb.has(k)) seen.both++;
      if (!esp.has(k) && !umb.has(k)) { seen.none++; if (azus.has(k)) seen.far++; }
    }
    expect(Object.values(seen).every((n) => n > 0), JSON.stringify(seen)).toBe(true);
  });
  it('names the first reason it is kept for', () => {
    const only = ALL_IVS.find((iv) => { const k = iv.join('/'); return esp.has(k) && !umb.has(k); })!;
    expect(keptForOthers(st, 0, only)[0].what).toBe('Espeon, Great top 100');
  });
  it('is nothing where evolutions aren\'t sorted along', () => {
    const alone = { ...st, targets: st.targets.map((t) => ({ ...t, family: false })) };
    for (const iv of ALL_IVS.filter((_, i) => i % 5 === 0)) expect(keptForOthers(alone, 0, iv)).toEqual([]);
  });
});
