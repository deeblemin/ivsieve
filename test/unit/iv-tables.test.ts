/** The "Matching IVs" tables: one per spread, each listing exactly what that spread keeps, ranked. */
import { describe, expect, it } from 'vitest';
import { spreadTables, ivTablesHtml, tableHtml, MAX_ROWS } from '../../src/app/ivTables';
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

  it('give each spread its own CPs and levels', () => {
    const [great, little] = spreadTables(sp('azumarill'), [rule('great'), rule('little')]);
    expect(great.name).toBe('Great League');
    expect(little.name).toBe('Little League');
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
    expect(html).toMatch(/data-ivt="3-0-1" disabled><b>Little League · 0 IVs<\/b>/);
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
