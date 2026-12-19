/** Shared pieces of the property tests: a deterministic PRNG (so failures reproduce) and random keeper specs. */
import { ALL_IVS, bestStats, type KeeperSpec } from '../../src/engine';

// These property tests take 1-2 minutes locally and several times that on shared CI machines with coverage on.
export const SLOW = process.env.CI ? 600_000 : 180_000;

export function randomTools(seed: number) {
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
  return { rand, pick, randomSpec };
}
