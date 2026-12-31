// Packs src/data/species.json for the page: one list per field instead of one object per species, ids left out
// where they follow from the name, and families as numbers (only which rows share one matters, never its name). About 8 KB smaller once compressed, in the main
// script and the worker alike. src/data/pack.ts unpacks it; a test checks the round trip gives the file back exactly.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { packRankings } from './rankings-lib.mjs';

/** The id a name gives: "Mr. Mime (Galarian)" gives "mr_mime_galarian". Must match idFromName in src/data/pack.ts. */
export const idFromName = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

export function packSpecies(rows) {
  const families = [...new Set(rows.map((r) => r.family).filter(Boolean))];
  const sparse = (k) => Object.fromEntries(rows.flatMap((r, i) => (r[k] === undefined ? [] : [[i, r[k]]])));
  return {
    name: rows.map((r) => r.name),
    // only ids that don't follow from the name
    id: Object.fromEntries(rows.flatMap((r, i) => (r.id === idFromName(r.name) ? [] : [[i, r.id]]))),
    dex: rows.map((r) => r.dex),
    base: rows.map((r) => [r.base.atk, r.base.def, r.base.hp]),
    family: rows.map((r) => (r.family ? families.indexOf(r.family) : -1)),
    mega: sparse('mega'),
    from: sparse('from'),
    sizes: sparse('sizes'),
    costume: sparse('costume'),
    types: sparse('types'),
    stays: sparse('stays'),
    needs: sparse('needs'),
    fromForms: sparse('fromForms'),
  };
}

/** Vite plugin: importing species.json gives the unpacked rows, shipped packed.
 * fromPage: for the worker build. The worker gets the rows from the page (src/app/workerEntry.ts) instead of shipping its own copy. */
export function speciesPlugin({ fromPage = false } = {}) {
  const VIRTUAL = '\0ivsieve-species';
  const file = fileURLToPath(new URL('../src/data/species.json', import.meta.url));
  const unpacker = fileURLToPath(new URL('../src/data/pack.ts', import.meta.url));
  return {
    name: 'ivsieve-pack-species',
    enforce: 'pre',
    resolveId(source) { return source.endsWith('/species.json') && !source.includes('?') ? VIRTUAL : null; },
    load(id) {
      if (id !== VIRTUAL) return null;
      if (fromPage) return `const rows = globalThis.__ivsieveSpecies;\nif (!Array.isArray(rows)) throw new Error('species table not sent by the page');\nexport default rows;\n`;
      this.addWatchFile?.(file);
      const packed = packSpecies(JSON.parse(readFileSync(file, 'utf8')));
      return `import { unpack } from ${JSON.stringify(unpacker)};\nexport default unpack(${JSON.stringify(packed)});\n`;
    },
  };
}

/** Vite plugin: importing rankings.json gives what the file holds, shipped with species as places in the species table. */
export function rankingsPlugin() {
  // The packed data is a module of its own: it is what vite.config.ts keeps in a file apart, without the species table it refers to.
  const VIRTUAL = '\0ivsieve-rankings', DATA = '\0ivsieve-packed-rankings';
  const at = (path) => fileURLToPath(new URL(path, import.meta.url));
  const file = at('../src/data/rankings.json'), species = at('../src/data/species.json');
  return {
    name: 'ivsieve-pack-rankings',
    enforce: 'pre',
    resolveId(source) { return source.endsWith('/rankings.json') && !source.includes('?') ? VIRTUAL : source === 'ivsieve-packed-rankings' ? DATA : null; },
    load(id) {
      if (id === VIRTUAL) return `import { unpackRankings } from ${JSON.stringify(at('../src/data/rankings-pack.ts'))};\nimport rows from ${JSON.stringify(species)};\nimport packed from 'ivsieve-packed-rankings';\nexport default unpackRankings(packed, rows.map((s) => s.id));\n`;
      if (id !== DATA) return null;
      this.addWatchFile?.(file);
      const ids = JSON.parse(readFileSync(species, 'utf8')).map((s) => s.id);
      return `export default ${JSON.stringify(packRankings(JSON.parse(readFileSync(file, 'utf8')), ids))};\n`;
    },
  };
}
