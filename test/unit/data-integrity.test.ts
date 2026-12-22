/**
 * The species list hangs together: every evolution link points at a listed species of the same family, each family
 * has one first stage, and Megas belong to their base form's family. A gap here means a card quietly covers fewer
 * earlier stages, or offers no "Use Gastrodon", so these hold for every row, not a few examples.
 */
import { describe, expect, it } from 'vitest';
import { MEGAS, SPECIES as ROWS } from '../../src/data';
import { laterForms } from '../../src/app/evolve';

/** First stages that share a family with another first stage, for a reason of the game's own. */
const EXTRA_ROOTS: Record<string, string> = {
  shedinja: 'appears beside Ninjask when Nincada evolves; nothing evolves into it',
  kleavor: "in Scyther's family, but the game's data has no evolution into it (Dec 2026)",
  wyrdeer: "in Stantler's family, but the game's data has no evolution into it (Dec 2026)",
};

describe('species data', () => {
  const rows = ROWS;
  const SPECIES = [...ROWS, ...MEGAS];
  it('every "evolves from" names a listed species of the same family', () => {
    const bad = rows.filter((s) => s.from !== undefined).filter((s) => !rows.some((x) => x.dex === s.from && x.family === s.family));
    expect(bad.map((s) => `${s.id} from #${s.from}`)).toEqual([]);
  });
  it('every row has a family', () => {
    expect(SPECIES.filter((s) => !s.family).map((s) => s.id)).toEqual([]);
  });
  it('each family has one first stage (by Pokédex number)', () => {
    const roots = new Map<string, Set<number>>();
    for (const s of rows) if (s.from === undefined && !(s.id in EXTRA_ROOTS)) roots.set(s.family!, (roots.get(s.family!) ?? new Set()).add(s.dex));
    expect([...roots].filter(([, d]) => d.size > 1).map(([f, d]) => `${f}: ${[...d].join(', ')}`)).toEqual([]);
  });
  it("Megas belong to their base form's family", () => {
    const byId = new Map(ROWS.map((s) => [s.id, s]));
    expect(SPECIES.filter((s) => s.mega && s.family !== byId.get(s.mega)?.family).map((s) => s.id)).toEqual([]);
  });
  it('every species with a listed evolution offers it', () => {
    // laterForms is what the card's "Use …" buttons come from.
    const missing = rows.filter((s) => s.from !== undefined).filter((s) => {
      const earlier = rows.filter((x) => x.dex === s.from);
      return earlier.length && earlier.every((e) => !laterForms(e).some((x) => x.dex === s.dex));
    });
    expect(missing.map((s) => s.id)).toEqual([]);
  });
});
