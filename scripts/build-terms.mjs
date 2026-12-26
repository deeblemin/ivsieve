// Builds src/data/terms.json: IV Sieve's search words in every game language, from the game's text files
// as published in sora10pls/holoholo-text (see game-sources.mjs). Only the keywords are kept.
// Also builds src/data/names/<language>.json: species names in each game language (see names-lib.mjs).
// Usage: node scripts/build-terms.mjs [--names-only]   (--names-only: the daily refresh; search words stay as they are,
// since a changed word needs checking in the game before it is used. It lists those that changed, and new ones, for the refresh to open an issue.)
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { staleGameText } from './data-lib.mjs';
import { GAME_MASTER, getJson, textTime, textUrl } from './game-sources.mjs';
import { changedWords, HELD_BACK, LANGUAGES, newWords, termsFor, textMap } from './terms-lib.mjs';
import { gameForms, nameKeys, namesFor } from './names-lib.mjs';

const out = { source: 'Pokémon GO text assets via sora10pls/holoholo-text', built: new Date().toISOString().slice(0, 10), languages: {} };
const rows = JSON.parse(readFileSync(new URL('../src/data/species.json', import.meta.url), 'utf8'));
const forms = gameForms(await getJson(GAME_MASTER));
// The copy could stop being updated: the refresh opens an issue when it is far behind the game.
const stale = staleGameText(textTime());
if (stale) console.warn(stale);
if (stale && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `stale=${stale}\n`);
const saved = JSON.parse(readFileSync(new URL('../src/data/terms.json', import.meta.url), 'utf8')).languages;
const words = []; // search words to look at
let keys;
const namesDir = new URL('../src/data/names/', import.meta.url);
mkdirSync(namesDir, { recursive: true });
for (const [file, name] of LANGUAGES) {
  const text = textMap(await getJson(textUrl(file)));
  const { terms, notes, fromName, blocked: unreadable } = termsFor(text);
  words.push(...changedWords(name, saved[file]?.terms ?? {}, terms));
  const blocked = unreadable || HELD_BACK.includes(file);
  if (file === 'english') { // English comes first: it says which text key names each row
    const found = nameKeys(rows, forms, text);
    keys = found.keys;
    words.push(...newWords(text));
    console.log(`names: ${Object.keys(keys).length} of ${rows.length} species rows; in English everywhere: ${found.missing.join(', ') || 'none'}`);
  } else if (!blocked) {
    writeFileSync(new URL(`names-${file}.json`, namesDir), JSON.stringify(namesFor(rows, keys, text, file === 'turkish' ? 'tr' : undefined)) + '\n');
  }
  out.languages[file] = { name, terms, notes, ...(fromName.length ? { fromRegionName: fromName } : {}), ...(blocked ? { blocked } : {}) };
  console.log(`${file.padEnd(22)} ${Object.keys(terms).length} terms${notes.length ? `, ${notes.length} notes` : ''}`);
}
for (const w of words) console.log(`search words: ${w}`);
if (words.length && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `words=${JSON.stringify(words)}\n`);
if (process.argv.includes('--names-only')) process.exit(0);
const en = out.languages.english.terms;
const odd = Object.entries(en).filter(([w, v]) => v !== w);
if (odd.length) { console.error('English words differ from what IV Sieve writes:', odd); process.exit(1); }
writeFileSync(new URL('../src/data/terms.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
