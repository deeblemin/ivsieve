/** The table under an IV that is looked up, against what the strings keep: it must not name a league for one they select, or miss one they leave. */
import { expect, it } from 'vitest';
import { asksOf } from '../../src/app/all/wants';
import { formsOfPick } from '../../src/app/all/keep';
import { needsOf } from '../../src/app/all/solve';
import { runAll } from '../../src/app/all/job';
import { standingsHtml } from '../../src/app/ivTables';
import { byId } from '../../src/app/plan';
import { rule, type Target } from '../../src/app/state';
import { displayName } from '../../src/data';
import { RANKINGS } from '../../src/data/rankings';
import { allState } from './all-species';

const ex = (species: string, more: object): Target => ({ species, family: true, rules: [{ ...rule('great'), ...more }] });
it.each([['the usual settings', []], ['exceptions', [ex('medicham', { topN: '30', rankBy: 'bulk' }), ex('azumarill', { topAtkMin: '95', cpMin: '1480' }), ex('slowbro_mega', { topN: '40' }), ex('altaria', { bestBuddy: false })]]] as [string, Target[]][])('agrees with the strings, with %s', async (_, targets) => {
  const st = allState({}, { targets, keepHundo: false, keepFunctional: false, keepNundo: false }), { wants } = asksOf(st, RANKINGS);
  const wrong: string[] = [];
  for (const { dex, keep } of (await needsOf(st, RANKINGS, async (tasks) => tasks.map(runAll))).filter((x, i) => i % 9 === 0 || [80, 133, 184, 260, 280, 308, 334].includes(x.dex))) {
    const asked = wants.filter((w) => w.dexes.includes(dex)).flatMap((w) => formsOfPick(byId.get(w.id)!).map((f) => ({ s: f, name: displayName(f), rules: w.rules })));
    if (!asked.length) continue;
    const ins = [...keep.keys()].filter((k) => keep[k]), outs = [...keep.keys()].filter((k) => !keep[k]);
    for (const k of [0xfff, 0x0ff, 0x3ff, ...[1, 2, 3].flatMap((j) => [ins[(j * 37) % ins.length], outs[(j * 733) % outs.length]])]) {
      const html = standingsHtml(asked, [k >> 8, (k >> 4) & 15, k & 15]), rows = html.match(/rowgroup">.*? <span/g) ?? [];
      if (html.includes('Kept for:') !== !!keep[k] || !rows.length || new Set(rows).size !== rows.length) wrong.push(`#${dex} ${k.toString(16)}: ${rows.join()}`);
    }
  }
  expect(wrong).toEqual([]);
}, 120_000);
