import type { Mon } from '../src/engine';
import { SPECIES } from '../src/data';

export const get = (id: string) => {
  const s = SPECIES.find((x) => x.id === id);
  if (!s) throw new Error(`no species ${id}`);
  return s;
};

export const mon = (iv: readonly [number, number, number], extra: Partial<Mon> = {}): Mon => ({
  dex: 184, family: [183, 184, 298], iv, cp: 500, hp: 100, flags: new Set(), tags: new Set(), ageDays: 0, region: 'johto', ...extra,
});

/** Deterministic PRNG so property-test failures reproduce. */
export function prng(seed: number) {
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  return { rand, pick };
}
