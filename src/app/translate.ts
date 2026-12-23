/** Word-by-word translation of IV Sieve's search strings (no word tables here, so the worker stays small). */
const SEP = /([&|,:;])/;
const RANGE = '(\\d+-\\d*|-?\\d+)';
const NUMS = new RegExp(`^${RANGE}\\*?$`);
const PREFIXED = new RegExp(`^(age|cp|hp|buddy|mega)${RANGE}$`);
const SUFFIXED = new RegExp(`^${RANGE}(attack|defense|hp)$`);

type Words = Readonly<Record<string, string>>;
const wordFor = (w: string, words: Words) => { const v = words[w]; if (!v) throw new Error(`no word for "${w}"`); return v; };

/** One term in another game language. Throws on a word there is no translation for. */
function translateTerm(tok: string, words: Words): string {
  const word = (w: string) => wordFor(w, words);
  const neg = tok.startsWith('!') ? '!' : '', body = neg ? tok.slice(1) : tok;
  let m: RegExpExecArray | null;
  if (body.startsWith('#')) return tok; // tags are the player's own words
  if (body === '@special') return `${neg}@${word('special')}`;
  if (body === '@3move') return tok; // reads a placeholder the game doesn't translate
  if (NUMS.test(body)) return tok; // Pokédex numbers and stars
  if ((m = PREFIXED.exec(body))) return `${neg}${word(m[1])}${m[2]}`;
  if ((m = SUFFIXED.exec(body))) return `${neg}${m[1]}${word(m[2])}`;
  if (/^[a-z]+$/.test(body)) return `${neg}${word(body)}`;
  throw new Error(`can't translate "${tok}"`);
}
const eachTerm = (text: string, f: (tok: string) => string) => text.split(SEP).map((tok) => (SEP.test(tok) || tok === '' ? tok : f(tok))).join('');

/**
 * Rewrites an English search string of IV Sieve's own into another game language using `words` (English word -> that
 * language). Symbols, numbers, Pokédex numbers, stars and tags stay as they are. Throws on a word it has no translation
 * for, so nothing is silently left in English.
 */
export const translateWith = (text: string, words: Words): string => eachTerm(text, (tok) => translateTerm(tok, words));

/** The same for terms the player typed: IV Sieve's own English words are translated ("!costume"), and everything else, such as
 * words already in the game's language, stays as typed. */
export const translateOwn = (text: string, words: Words): string => eachTerm(text, (tok) => {
  const lead = /^\s*/.exec(tok)![0], t = tok.trim(), w = keywordOf(t.replace(/^!/, '').toLowerCase());
  return w !== null && Object.prototype.hasOwnProperty.call(words, w) ? `${lead}${translateTerm(t.toLowerCase(), words)}` : tok;
});

/** A whole string for the player: the core IV Sieve wrote, then the player's own terms. */
export function translatePiece(p: { text: string; core?: string }, words: Words): string {
  if (p.core === undefined) return translateWith(p.text, words);
  return translateWith(p.core, words) + translateOwn(p.text.slice(p.core.length), words);
}

/** The site word a term (without "!") is written with, if any: "cp1500-" -> "cp", "4attack" -> "attack", "@special" -> "special". */
export function keywordOf(body: string): string | null {
  if (body === '@special') return 'special';
  const m = PREFIXED.exec(body) ?? SUFFIXED.exec(body);
  if (m) return PREFIXED.test(body) ? m[1] : m[2];
  return /^[a-z]+$/.test(body) ? body : null;
}
