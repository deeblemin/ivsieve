/* The rankings as they ship (scripts/rankings-lib.mjs packs them), read back into what src/data/rankings.json holds. */
type Packed = [rows: number[], steps: number[], ranks?: number[]];
interface PackedRankings { open: Record<string, Packed>; mega: Record<string, Packed>; cups: { species: number[] }[]; [other: string]: unknown }

export function unpackRankings(p: PackedRankings, ids: readonly string[]) {
  const list = ([rows, steps, ranks]: Packed) => { let score = 100; return rows.map((r, i) => { score -= steps[i]; return ranks ? [ids[r], score, ranks[i]] : [ids[r], score]; }); };
  const each = (o: Record<string, Packed>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, list(v)]));
  return { ...p, open: each(p.open), mega: each(p.mega), cups: p.cups.map((c) => ({ ...c, species: c.species.map((r) => ids[r]) })) };
}
