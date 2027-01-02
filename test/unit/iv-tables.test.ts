/** The "Matching IVs" tables: one per spread, each listing exactly what that spread keeps, ranked. */
import { describe, expect, it } from 'vitest';
import { spreadTables, standings, standingsHtml, ivTablesHtml, tableHtml, MAX_ROWS } from '../../src/app/ivTables';
import { byId, ivReport, plan, ruleKeepers } from '../../src/app/plan';
import { example, rule, type Rule } from '../../src/app/state';
import { inseparableForms, storageForm, type SpeciesRow } from '../../src/data';

const key = (iv: readonly number[]) => iv.join('/');
const sp = (id: string) => byId.get(id)!;
const r = (o: Partial<Rule>, league: Rule['league'] = 'great'): Rule => ({ ...rule(league), ...o });

/** The rows of every table, as the set of IVs each spread shows. */
function check(s: SpeciesRow, rules: Rule[]) {
  spreadTables(s, rules).forEach((t, ri) => {
    const regular = ruleKeepers(s, { ...rules[ri], bestBuddy: false }).map(key);
    const all = ruleKeepers(s, rules[ri]).map(key);
    expect(t.rows.map((x) => key(x.iv)).sort()).toEqual([...regular].sort());
    expect([...t.rows, ...t.buddy].map((x) => key(x.iv)).sort()).toEqual([...all].sort());
    for (const rows of [t.rows, t.buddy]) expect(rows.map((x) => x.rank)).toEqual(rows.map((x) => x.rank).sort((a, z) => a - z));
  });
}

describe('IV tables', () => {
  it('list exactly the IVs each spread keeps, split into regular and best-buddy-only', () => {
    check(sp('medicham'), [rule('great'), rule('little')]);
    check(sp('azumarill'), [r({ rankBy: 'bulk', topAtkMin: '96' }), r({ cpMin: '1490', topN: '20' })]);
    check(sp('registeel'), [r({ mode: 'stats', atkMin: '90', defMin: '150' }, 'great'), r({}, 'master')]);
    check(sp('venusaur_mega'), [rule('great'), rule('ultra')]); // a Mega uses its own stats
  });

  it('say what each spread asks for', () => {
    const says = (o: Partial<Rule>) => spreadTables(sp('azumarill'), [r(o)])[0].rule;
    expect(says({})).toBe('top 100, up to level 50');
    expect(says({ rankBy: 'bulk', topN: '1500', topAtkMin: '96', cpMin: '1400' })).toBe('top 1,500 by bulk, Attack 96+, CP 1400+, up to level 50');
    expect(says({ mode: 'stats', defMin: '140', topAtkMin: '96' })).toBe('your stat limits, up to level 50'); // the minimum is of the other kind
  });
  it('give each spread its own CPs and levels', () => {
    const [great, little] = spreadTables(sp('azumarill'), [rule('great'), rule('little')]);
    expect(great.name).toBe('Great League');
    expect(little.name).toBe('Little Cup');
    expect(Math.max(...little.rows.map((x) => x.stats.cp))).toBeLessThanOrEqual(500);
    expect(Math.max(...great.rows.map((x) => x.stats.cp))).toBeGreaterThan(500);
    for (const x of great.rows) expect(x.stats.level).toBeLessThanOrEqual(50);
    expect(spreadTables(sp('azumarill'), [rule('great'), rule('great')]).map((t) => t.name)).toEqual(['Great League #1', 'Great League #2']);
  });

  it('rank as the IV check does, with ties sharing a rank and counted past the top N', () => {
    const s = sp('medicham');
    const rules = [r({ bestBuddy: false }), r({ bestBuddy: false, rankBy: 'bulk', topAtkMin: '100' })];
    spreadTables(s, rules).forEach((t, ri) => {
      for (const x of t.rows) expect(x.rank).toBe(ivReport(s, [rules[ri]], x.iv)[0].rank);
      expect(t.tied).toBe(t.rows.length - 100);
    });
    // Medicham's Great League top 100 runs long because of ties.
    const [great] = spreadTables(s, [rule('great')]);
    expect(great.tied).toBeGreaterThan(0);
    expect(great.rows.filter((x) => x.rank === great.rows[0].rank).length).toBeGreaterThan(1);
  });

  it('cover every keeper: spreads, forms picked together, and the keeps that need no league', () => {
    for (const id of ['giratina_altered', 'azumarill']) {
      const st = { ...example(), targets: [{ species: id, family: false, rules: [rule('great'), rule('ultra')] }] };
      const tp = plan(st).targets[0]!;
      const s = tp.species;
      const shown = new Set<string>();
      for (const f of [s, ...inseparableForms(storageForm(s))]) for (const t of spreadTables(f, st.targets[0].rules)) for (const x of [...t.rows, ...t.buddy]) shown.add(key(x.iv));
      for (const [k, tags] of tp.why) if (!tags.every((g) => /hundo|Nundo/i.test(g))) expect(shown.has(k), k).toBe(true);
      const html = ivTablesHtml(tp, st.targets[0].rules);
      expect(html).toMatch(/Also kept: Hundo: 15\/15\/15( · Functional hundo: 15\/15\/14)? · Nundo: 0\/0\/0</);
      if (id === 'giratina_altered') {
        expect(html).toMatch(/<h4 class="ivt-form">Giratina \(Altered\)<\/h4>/);
        expect(html).toMatch(/<h4 class="ivt-form">Giratina \(Origin\)<\/h4>/);
      } else expect(html).not.toMatch(/ivt-form/);
    }
  });

  it('cap long tables and say how many there are', () => {
    const rules = [r({ mode: 'stats' }, 'master')]; // no limits: every IV
    const st = { ...example(), keepHundo: false, keepFunctional: false, keepNundo: false, targets: [{ species: 'azumarill', family: false, rules }] };
    const [t] = spreadTables(sp('azumarill'), rules);
    const html = tableHtml(t);
    expect(html.match(/<tr><td>/g)).toHaveLength(MAX_ROWS);
    expect(html).toMatch(/Showing the best 500 of 4,096\./);
    const list = ivTablesHtml(plan(st).targets[0]!, rules);
    expect(list).toMatch(/Master League · 4,096 IVs/);
    expect(list).not.toMatch(/Also kept/);
  });

  it('list each spread as a button that opens its table, disabled when it keeps nothing', () => {
    const rules = [rule('great'), r({ topN: '0' }, 'little')];
    const st = { ...example(), targets: [{ species: 'azumarill', family: false, rules }] };
    const html = ivTablesHtml(plan(st).targets[0]!, rules, 3);
    expect(html).toMatch(/<button type="button" class="ivt-open" data-ivt="3-0-0"><b>Great League · 100 IVs<\/b><span class="meta">top 100, up to level 50<\/span><span class="ivt-go">Show IVs/);
    expect(html).toMatch(/data-ivt="3-0-1" disabled><b>Little Cup · 0 IVs<\/b>/);
    expect(tableHtml(spreadTables(sp('azumarill'), rules)[1])).toBe('<p class="hint">None.</p>');
  });
  it('give forms with the same stats one set of tables, named for all of them', () => {
    const heads = (id: string) => {
      const st = { ...example(), targets: [{ species: id, family: false, rules: [rule('great')] }] };
      return [...ivTablesHtml(plan(st).targets[0]!, st.targets[0].rules).matchAll(/ivt-form">([^<]*)/g)].map((m) => m[1]);
    };
    expect(heads('wormadam_plant')).toEqual(['Wormadam (Plant &amp; Sandy)', 'Wormadam (Trash)']);
    expect(heads('rotom')).toEqual(['Rotom', 'Rotom (Fan, Frost, Heat, Mow &amp; Wash)']);
  });
});

describe('where one IV stands', () => {
  it('agrees with the full tables on what is kept, its rank and its stats', () => {
    for (const [id, x] of [['medicham', rule('great')], ['azumarill', r({ rankBy: 'bulk', topAtkMin: '96' })], ['registeel', r({ bestBuddy: true })], ['venusaur_mega', rule('ultra')]] as const) {
      const [t] = spreadTables(sp(id), [x]), rows = new Map([...t.rows, ...t.buddy].map((v) => [key(v.iv), v]));
      for (let k = 0; k < 4096; k += 37) { const iv = [k >> 8, (k >> 4) & 15, k & 15] as const, at = standings(sp(id), x, [...iv]); expect(at.some((v) => v.kept)).toBe(rows.has(key(iv))); }
      for (const v of rows.values()) expect(standings(sp(id), x, v.iv)).toContainEqual({ ...v, kept: true, buddy: t.buddy.some((b) => key(b.iv) === key(v.iv)) });
    }
  });
  it('shows each league it is sorted for, and whether it is a keeper there', () => {
    const asked = [{ s: sp('azumarill'), name: 'Azumarill', rules: [rule('great'), rule('ultra'), rule('master'), rule('little')] }];
    const kept = standingsHtml(asked, [0, 15, 15]), not = standingsHtml(asked, [15, 0, 0]);
    const marks = (html: string) => [...html.matchAll(/<div>(.*?)<\/div>.*?>(✓ Keeper|✗ Not for this league)</g)].map((m) => `${m[2][0]} ${m[1]}`);
    expect(marks(kept)[0]).toBe('✓ Azumarill, Great League');
    expect(marks(kept)).toContain('✗ Azumarill, Master League');
    expect(marks(not).filter((x) => x.startsWith('✓'))).toEqual([]);
    expect(not).toContain('only the best 100 are kept');
    const strict = [{ ...asked[0], rules: [{ ...rule('great'), topN: '50', topAtkMin: '95', cpMin: '1480' }] }];
    expect(standingsHtml(strict, [0, 15, 15])).toContain('only the best 50 with Attack 95+, CP 1480+ are kept');
  });
  it('folds away those that are not keepers when there are many', () => {
    const many = ['azumarill', 'medicham', 'swampert', 'altaria'].map((id) => ({ s: sp(id), name: id, rules: [rule('great'), rule('ultra')] }));
    const [open, folded] = standingsHtml(many, [0, 15, 15]).split('<details>');
    expect(open).toContain('✓ Keeper');
    expect(folded).not.toContain('✓ Keeper');
    expect(+/<summary>(\d+) more/.exec(folded)![1]).toBe(folded.match(/<tbody>/g)!.length);
    expect(standingsHtml([], [0, 15, 15])).toBe('');
  });
  it('has one row for species with the same stats, however often they are asked about', () => {
    const [a, b] = ['gardevoir', 'gallade'].map((id) => ({ s: sp(id), name: id, rules: [rule('great')] }));
    const html = standingsHtml([a, b, a], [0, 14, 15]);
    expect(html.match(/<tbody>/g)).toHaveLength(1);
    expect(html).toContain('gardevoir and gallade, Great League');
  });
  it('has one row for a species kept at two sizes in a league, with the larger', () => {
    const ask = (topN: string) => ({ s: sp('medicham'), name: 'Medicham', rules: [{ ...rule('great'), topN }] });
    for (const asked of [[ask('100'), ask('20')], [ask('20'), ask('100')]]) for (const iv of [[8, 15, 15], [15, 0, 0]] as [number, number, number][]) {
      const html = standingsHtml(asked, iv);
      expect(html.match(/<tbody>/g)).toHaveLength(1);
      expect(html).toContain('the best 100');
    }
  });
  it('tells apart how it ranks as a best buddy and how it ranks otherwise', () => {
    const ask = (topN: string, bestBuddy = true) => ({ s: sp('medicham'), name: 'Medicham', rules: [{ ...rule('great'), topN, bestBuddy }] });
    const heads = (...asked: ReturnType<typeof ask>[]) => [...standingsHtml(asked, [3, 15, 15]).matchAll(/<div>(.*?)<\/div><span class="\w+-mark">(.*?)<\/span><span class="meta">(.*?)<\/span><\/th><\/tr><tr><td>(\d+)<\/td><td>[\d,]+<\/td><td>([\d.]+)/g)].map((m) => [m[1] + m[2] + m[3], m[4], m[5]]);
    const buddy = (n: number) => [`Medicham as a best buddy, Great League✓ Keeper: among the best ${n}`, '5', '51'], regular = ['Medicham, Great League✓ Keeper: among the best 100', '63', '50'];
    expect(heads(ask('20'))).toEqual([['Medicham, Great League✗ Not for this league: only the best 20 are kept', '63', '50'], buddy(20)]);
    expect(heads(ask('20'), ask('100'))).toEqual([regular, buddy(100)]);
    expect(heads(ask('100', false))).toEqual([regular]);
  });
  it('puts keepers first, by rank, then those the fewest places short', () => {
    const ask = (id: string, topN: string, league: Rule['league'] = 'great') => ({ s: sp(id), name: id, rules: [r({ topN, bestBuddy: false }, league)] });
    const iv = [0, 15, 15] as const, rank = (id: string, league: Rule['league'] = 'great') => standings(sp(id), r({ bestBuddy: false }, league), [...iv])[0].rank;
    const ids = ['medicham', 'swampert', 'lanturn', 'azumarill', 'altaria', 'whiscash'];
    const names = (asked: ReturnType<typeof ask>[]) => [...standingsHtml(asked, [...iv]).matchAll(/<div>(\w+), /g)].map((m) => m[1]);
    const byRank = [...ids].sort((a, b) => rank(a) - rank(b));
    expect(new Set(ids.map((id) => rank(id))).size).toBe(ids.length); // or the order below says nothing
    expect(names(ids.map((id) => ask(id, '4096')))).toEqual(byRank);
    // None kept: each falls short of its own number by another count, here the opposite of their ranks.
    const short = byRank.map((id, i) => ask(id, String(Math.max(1, rank(id) - (ids.length - i))))).filter((a) => rank(a.name) > Number(a.rules[0].topN));
    const places = (a: ReturnType<typeof ask>) => rank(a.name) - Number(a.rules[0].topN);
    expect(short.length).toBeGreaterThan(3);
    expect(names([short[1], short[0], ...short.slice(2)])).toEqual([...short].sort((a, b) => places(a) - places(b)).map((a) => a.name));
    // A keeper comes before one of a better rank that isn't.
    const i = byRank.findIndex((id) => rank(id) > 1), best = byRank[i], next = byRank[i + 1];
    expect(names([ask(best, String(rank(best) - 1)), ask(next, '4096')])).toEqual([next, best]);
  });
  it('goes by the stat limits where a rule has those, and by bulk where it says so', () => {
    const ask = (o: Partial<Rule>) => standingsHtml([{ s: sp('medicham'), name: 'Medicham', rules: [r({ bestBuddy: false, ...o })] }], [0, 15, 15]);
    expect(ask({ mode: 'stats', defMin: '10' })).toContain('✓ Keeper</span><span class="meta">: within your stat limits');
    expect(ask({ mode: 'stats', defMin: '900' })).toContain(': outside your stat limits');
    expect(ask({ rankBy: 'bulk', topN: '4096' })).toContain('among the best 4,096 by bulk');
    expect(ask({ topN: '4096', topAtkMin: '50' })).toContain('among the best 4,096 with Attack 50+');
    expect(ask({ mode: 'stats', defMin: '10', topAtkMin: '50' })).not.toContain('Attack 50');
  });
  it('shows a form kept by either of two rules for a league as a keeper, and stats to one decimal', () => {
    const bulk = r({ bestBuddy: false, rankBy: 'bulk', topN: '20' }), best = r({ bestBuddy: false, topN: '100' }), s = sp('medicham'), by = (x: Rule) => new Set(ruleKeepers(s, x).map(key)), not = by(best);
    const only = ruleKeepers(s, bulk).find((iv) => !not.has(key(iv)))!;
    const html = standingsHtml([{ s, name: 'Medicham', rules: [best, bulk] }], only);
    expect(html).toContain('<span class="ok-mark">✓ Keeper</span><span class="meta">: among the best 20 by bulk');
    expect(html.match(/<tbody>/g)).toHaveLength(1);
    expect(html).toMatch(/<td>\d+(\.5)?<\/td><td>\d+\.\d<\/td><td>\d+\.\d<\/td><td>\d+<\/td>/);
    expect(standingsHtml([{ s, name: 'Medicham', rules: [best] }], only)).toContain('<span class="bad-mark">✗ Not for this league');
  });
  it('folds from seven rows on, and never a keeper', () => {
    const ask = (topN: string) => (id: string) => ({ s: sp(id), name: id, rules: [r({ bestBuddy: false, topN })] });
    const six = ['medicham', 'swampert', 'lanturn', 'azumarill', 'altaria', 'whiscash'], rows = (html: string) => html.split('<details>').map((x) => x.match(/<tbody>/g)!.length);
    expect(rows(standingsHtml(six.map(ask('1')), [15, 0, 0]))).toEqual([6]);
    expect(rows(standingsHtml([...six, 'umbreon'].map(ask('1')), [15, 0, 0]))).toEqual([3, 4]);
    expect(rows(standingsHtml([...six.map(ask('4096')), ask('1')('umbreon')], [15, 0, 0]))).toEqual([6, 1]);
    expect(rows(standingsHtml([...six, 'umbreon'].map(ask('4096')), [15, 0, 0]))).toEqual([7]);
  });
});
