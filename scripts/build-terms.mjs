// Builds src/data/terms.json: IV Sieve's search words in every game language, from the game's text files
// as published by PokeMiners (https://github.com/PokeMiners/pogo_assets). Only the keywords are kept.
// Usage: node scripts/build-terms.mjs
import { writeFileSync } from 'node:fs';
import { LANGUAGES, termsFor, textMap } from './terms-lib.mjs';

const BASE = 'https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Texts/Latest%20APK/JSON/i18n_';
const out = { source: 'Pokémon GO text assets via PokeMiners/pogo_assets', built: new Date().toISOString().slice(0, 10), languages: {} };
for (const [file, name] of LANGUAGES) {
  const res = await fetch(`${BASE}${file}.json`);
  if (!res.ok) { console.error(`${file}: HTTP ${res.status}`); process.exit(1); }
  const { terms, notes, fromName, blocked } = termsFor(textMap(await res.json()));
  out.languages[file] = { name, terms, notes, ...(fromName.length ? { fromRegionName: fromName } : {}), ...(blocked ? { blocked } : {}) };
  console.log(`${file.padEnd(22)} ${Object.keys(terms).length} terms${notes.length ? `, ${notes.length} notes` : ''}`);
}
const en = out.languages.english.terms;
const odd = Object.entries(en).filter(([w, v]) => v !== w);
if (odd.length) { console.error('English words differ from what IV Sieve writes:', odd); process.exit(1); }
writeFileSync(new URL('../src/data/terms.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
