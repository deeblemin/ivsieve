/** The species data ships packed (one list per field); unpacked, it must be exactly the file. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain JS module without types
import { packSpecies, idFromName as packId, rankingsPlugin } from '../../scripts/pack-species.mjs';
import { unpack, idFromName } from '../../src/data/pack';
import { unpackRankings } from '../../src/data/rankings-pack';
import loaded from '../../src/data/species.json';

const file = JSON.parse(readFileSync(new URL('../../src/data/species.json', import.meta.url), 'utf8'));
/** The file as the page sees it: family names become numbers in order of first appearance, so rows share a family exactly when they did. */
type Row = { family: string | null };
const named = <T extends Row>(rows: T[]): T[] => { const f = [...new Set(rows.map((r) => r.family).filter(Boolean))]; return rows.map((r) => ({ ...r, family: r.family ? `F${f.indexOf(r.family)}` : null })); };

describe('packed species data', () => {
  it('unpacks to exactly the file, every field of every row (families by which rows share one)', () => {
    expect(unpack(packSpecies(file))).toStrictEqual(named(file));
  });
  it('is what the page loads', () => {
    expect(loaded).toStrictEqual(named(file));
  });
  it('works ids out from names the same way on both sides, keeping the ones that differ', () => {
    for (const n of ['Mr. Mime (Galarian)', "Farfetch'd", 'Nidoran Female', 'Zygarde (10% Forme)', 'Flabébé']) expect(idFromName(n)).toBe(packId(n));
    const packed = packSpecies(file);
    expect(Object.keys(packed.id).length).toBeGreaterThan(0);
    expect(Object.keys(packed.id).length).toBeLessThan(file.length / 10);
  });
  it('keeps rows without a family, and with sizes or a Mega form', () => {
    const rows = [
      { id: 'x_y', name: 'X (Y)', dex: 1, base: { atk: 1, def: 2, hp: 3 }, family: null },
      { id: 'odd_id', name: 'X (Mega)', dex: 1, base: { atk: 4, def: 5, hp: 6 }, family: 'FAMILY_X', mega: 'x_y', from: 2, sizes: ['xs', 'm'] },
    ];
    expect(unpack(packSpecies(rows))).toStrictEqual(named(rows));
  });
});

describe('the rankings, in the built page', () => {
  const plugin = rankingsPlugin(), run = async (code: string) => import(`data:text/javascript,${encodeURIComponent(code)}`);
  it('takes the place of the file, before anything else reads it', () => {
    expect(plugin.enforce).toBe('pre');
    const at = plugin.resolveId('./rankings.json');
    expect(at).toMatch(/^\0/);
    expect(plugin.resolveId('./rankings.json?raw')).toBeNull();
    expect(plugin.resolveId('./species.json')).toBeNull();
    const data = plugin.resolveId('ivsieve-packed-rankings');
    expect(data).toMatch(/^\0/);
    expect(data).not.toBe(at);
    expect(plugin.load('src/main.ts')).toBeNull();
  });
  it('holds them packed, and reads them back with the species table', async () => {
    const source = readFileSync(new URL('../../src/data/rankings.json', import.meta.url), 'utf8');
    const watched: string[] = [], packed = (await run(plugin.load.call({ addWatchFile: (f: string) => watched.push(f) }, plugin.resolveId('ivsieve-packed-rankings')))).default;
    expect(watched).toEqual([expect.stringMatching(/src\/data\/rankings\.json$/)]);
    expect(unpackRankings(packed, file.map((s: { id: string }) => s.id))).toEqual(JSON.parse(source));
    const code: string = plugin.load(plugin.resolveId('./rankings.json'));
    expect(code).toMatch(/import \{ unpackRankings \} from ".*\/src\/data\/rankings-pack\.ts"/);
    expect(code).toMatch(/import rows from ".*\/src\/data\/species\.json"/);
    expect(code).toContain("from 'ivsieve-packed-rankings'");
    expect(code).toContain('unpackRankings(packed, rows.map((s) => s.id))');
  });
});
