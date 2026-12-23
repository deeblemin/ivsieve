// Unpacks the species data as scripts/pack-species.mjs packs it for the page (one list per field).
import type { SpeciesRow } from './index';

export interface PackedSpecies {
  name: string[]; id: Record<number, string>; dex: number[]; base: [number, number, number][];
  family: number[]; mega: Record<number, string>; from: Record<number, number>; sizes: Record<number, string[]>;
  needs: Record<number, 'male' | 'female'>; fromForms: Record<number, string[]>; costume: Record<number, true>; types: Record<number, string[]>; stays: Record<number, true>;
}

/** The id a name gives: "Mr. Mime (Galarian)" gives "mr_mime_galarian". Must match idFromName in scripts/pack-species.mjs. */
export const idFromName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

export function unpack(p: PackedSpecies): SpeciesRow[] {
  return p.name.map((name, i) => {
    const [atk, def, hp] = p.base[i];
    const r: SpeciesRow = { id: p.id[i] ?? idFromName(name), name, dex: p.dex[i], base: { atk, def, hp }, family: p.family[i] < 0 ? null : `F${p.family[i]}` }; // the game's family names aren't shipped: only which rows share one
    if (p.mega[i] !== undefined) r.mega = p.mega[i];
    if (p.from[i] !== undefined) r.from = p.from[i];
    if (p.sizes[i] !== undefined) r.sizes = p.sizes[i];
    if (p.costume[i]) r.costume = true;
    if (p.types[i] !== undefined) r.types = p.types[i];
    if (p.stays[i]) r.stays = true;
    if (p.needs[i] !== undefined) r.needs = p.needs[i];
    if (p.fromForms[i] !== undefined) r.fromForms = p.fromForms[i];
    return r;
  });
}
