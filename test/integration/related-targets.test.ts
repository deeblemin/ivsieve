/**
 * Related species targeted together: forms of one Pokedex number, a species and its earlier forms, regional lines.
 * Their form terms differ, so they used to share no strings (the safety check refused them). A full sweep of every
 * such pair passed when this was written; these are the kinds that failed before.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, rule, guardsFor, GUARD_LABELS, clampLen, type State, type League } from '../../src/app/state';
import { verify } from '../../src/engine';
import { dexInfo } from '../../src/data';

const CASES: [string, boolean, string[]][] = [
  ['Meowth, all three forms', false, ['meowth', 'meowth_alolan', 'meowth_galarian']],
  ['Cubone with Alolan Marowak', true, ['cubone', 'marowak_alolan']],
  ['Pikachu with Raichu', true, ['pikachu', 'raichu']],
  ['Pikachu with Alolan Raichu', true, ['pikachu', 'raichu_alolan']],
  ['Zigzagoon with Obstagoon', true, ['zigzagoon', 'obstagoon']],
  ['Slowbro with Galarian Slowking', true, ['slowbro', 'slowking_galarian']],
  ['Mime Jr. with Mr. Rime', true, ['mime_jr', 'mr_rime']],
  ['Rowlet with Hisuian Decidueye', true, ['rowlet', 'decidueye_hisuian']],
  ['Stunfisk, both forms', true, ['stunfisk', 'stunfisk_galarian']],
  ['Gourgeist, all four sizes', true, ['gourgeist_small', 'gourgeist_average', 'gourgeist_large', 'gourgeist_super']],
  ['Pumpkaboo Average with Gourgeist Large', true, ['pumpkaboo_average', 'gourgeist_large']],
  ['Pumpkaboo Small with Gourgeist Average', true, ['pumpkaboo_small', 'gourgeist_average']],
  ['Indeedee, both genders', false, ['indeedee_female', 'indeedee_male']],
  ['Lechonk with female Oinkologne', true, ['lechonk', 'oinkologne_female']],
  ['Meowstic, both genders, with Espurr', true, ['meowstic', 'meowstic_female', 'espurr']],
];
const leagues: League[] = ["great", "ultra", "little", "great"];

describe('related species targeted together', () => {
  for (const [name, family, ids] of CASES) {
    it(`builds safe strings: ${name}`, () => {
      const st: State = { ...example(), targets: ids.map((species, i) => ({ species, family, rules: [rule(leagues[i % 4])] })) };
      const { entries } = plan(st);
      const guards = guardsFor(st);
      const userTerms = guards.filter((g) => !GUARD_LABELS.some(([t]) => t === g));
      const out = optimize({ entries, guards, userTerms, extraTerms: [], maxLen: clampLen(st.maxLen), prefer: st.prefer });
      expect(out, 'no strings').not.toBeNull();
      expect(out!.result.pieces.length).toBeGreaterThan(0);
      // an independent check, keeper by keeper, of each target on its own terms
      expect(verify(entries, out!.result.pieces, dexInfo, undefined, userTerms).failures).toEqual([]);
    }, 30_000);
  }
});
