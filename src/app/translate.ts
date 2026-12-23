/** Word-by-word translation of IV Sieve's search strings (no word tables here, so the worker stays small). */
const SEP = /([&|,:;])/;
const RANGE = '(\\d+-\\d*|-?\\d+)';
const NUMS = new RegExp(`^${RANGE}\\*?$`);
const PREFIXED = new RegExp(`^(age|cp|hp|buddy|mega)${RANGE}$`);
const SUFFIXED = new RegExp(`^${RANGE}(attack|defense|hp)$`);

/** Every type, as the game's own text names it in each language. */
export const TYPES = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy'];
/** An attack slot (1 fast, 2 and 3 charged) and what its attack is: "@3fire", "@special". */
const ATTACK = new RegExp(`^@(?:special|([123])(special|${TYPES.join('|')}))$`);
/**
 * "Has no second charged attack". It reads a placeholder in the empty slot that no text file of the game has: it works in
 * English, and not in Spanish (device tests, Dec 2026). So only English writes it (see wordsFor). Elsewhere the same is
 * said with words the game does translate: an attack there would have one of the 18 types.
 */
export const NO_SECOND = '@3move';

type Words = Readonly<Record<string, string>>;
const wordFor = (w: string, words: Words) => { const v = words[w]; if (!v) throw new Error(`no word for "${w}"`); return v; };

/** One term in another game language. Throws on a word there is no translation for. */
function translateTerm(tok: string, words: Words): string {
  const word = (w: string) => wordFor(w, words);
  const neg = tok.startsWith('!') ? '!' : '', body = neg ? tok.slice(1) : tok;
  let m: RegExpExecArray | null;
  if (body.startsWith('#')) return tok; // tags are the player's own words
  if ((m = ATTACK.exec(body))) return `${neg}@${m[1] ?? ''}${word(m[2] ?? 'special')}`;
  if (body === NO_SECOND) return words[NO_SECOND] ? tok : neg ? TYPES.map((t) => `@3${word(t)}`).join(',') : TYPES.map((t) => `!@3${word(t)}`).join('&');
  if (NUMS.test(body)) return tok; // Pokédex numbers and stars
  if ((m = PREFIXED.exec(body))) return `${neg}${word(m[1])}${m[2]}`;
  if ((m = SUFFIXED.exec(body))) return `${neg}${m[1]}${word(m[2])}`;
  if (/^[a-z]+$/.test(body)) return `${neg}${word(body)}`;
  throw new Error(`can't translate "${tok}"`);
}
const eachTerm = (text: string, f: (tok: string, alone: boolean) => string) => text.split(/([&|])/).map((clause) => {
  const parts = clause.split(SEP);
  return parts.map((tok) => (SEP.test(tok) || tok === '' ? tok : f(tok, parts.length === 1))).join('');
}).join('');
/** Terms joined by "&" can't stand in for one term among others joined by ",". */
const splits = (tok: string, alone: boolean, words: Words) => !alone && tok === NO_SECOND && !words[NO_SECOND];

/**
 * Rewrites an English search string of IV Sieve's own into another game language using `words` (English word -> that
 * language). Symbols, numbers, Pokédex numbers, stars and tags stay as they are. Throws on a word it has no translation
 * for, so nothing is silently left in English.
 */
export const translateWith = (text: string, words: Words): string => eachTerm(text, (tok, alone) => {
  if (splits(tok, alone, words)) throw new Error(`can't translate "${tok}" beside other terms`);
  return translateTerm(tok, words);
});

/** The same for terms the player typed: IV Sieve's own English words are translated ("!costume"), and everything else, such as
 * words already in the game's language, stays as typed. */
export const translateOwn = (text: string, words: Words): string => eachTerm(text, (tok, alone) => {
  const lead = /^\s*/.exec(tok)![0], t = tok.trim(), ws = keywordsOf(t.replace(/^!/, '').toLowerCase());
  return ws.length && ws.every((w) => Object.prototype.hasOwnProperty.call(words, w)) && !splits(t.toLowerCase(), alone, words) ? `${lead}${translateTerm(t.toLowerCase(), words)}` : tok;
});

/** A whole string for the player: the core IV Sieve wrote, then the player's own terms. */
export function translatePiece(p: { text: string; core?: string }, words: Words): string {
  if (p.core === undefined) return translateWith(p.text, words);
  return translateWith(p.core, words) + translateOwn(p.text.slice(p.core.length), words);
}

/** The site words a term (without "!") is written with: "cp1500-" -> cp, "4attack" -> attack, "@3move" -> every type. */
export function keywordsOf(body: string): readonly string[] {
  if (body === NO_SECOND) return TYPES;
  const m = PREFIXED.exec(body);
  if (m) return [m[1]];
  const x = SUFFIXED.exec(body) ?? ATTACK.exec(body);
  if (x) return [x[2] ?? 'special'];
  return /^[a-z]+$/.test(body) ? [body] : [];
}
