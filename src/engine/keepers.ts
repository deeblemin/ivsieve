import { ALL_IVS, bestStats } from './stats';
import type { BaseStats, Bound, IV, KeeperSpec } from './types';

const within = (v: number, b?: Bound) => !b || ((b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max));

export function qualifies(base: BaseStats, iv: IV, spec: KeeperSpec, maxLevel: number): boolean {
  const s = bestStats(base, iv, spec.cap, maxLevel);
  if (!s) return false;
  return within(s.atk, spec.atk) && within(s.def, spec.def) && within(s.hp, spec.hp) && within(s.product, spec.product);
}

/** All IV combinations that meet the spec. With Best Buddy on, an IV qualifies at either level limit. */
export function keepers(base: BaseStats, spec: KeeperSpec): IV[] {
  return ALL_IVS.filter(
    (iv) => qualifies(base, iv, spec, spec.maxLevel) || (spec.bestBuddy && qualifies(base, iv, spec, spec.maxLevel + 1)),
  );
}
