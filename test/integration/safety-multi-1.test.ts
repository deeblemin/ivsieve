/** Zero false negatives with several targets at once (a property test, in two batches so they can run in parallel). */
import { describe, expect, it } from 'vitest';
import { buildTransfer, DEFAULT_GUARDS, keepers, verify, type Entry } from '../../src/engine';
import { SPECIES, dexInfo, familyDex, formTerms, formBases } from '../../src/data';
import { SLOW, randomTools } from './random';

const { rand, pick, randomSpec } = randomTools(24680);

describe('zero false negatives (property test)', () => {
  const released = SPECIES.filter((s) => s.base.atk > 0);
  it('handles several targets, including the same species in two leagues (batch 1 of 2)', () => {
    for (let i = 0; i < 20; i++) {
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
});
