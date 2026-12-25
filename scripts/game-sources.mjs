// Where the game's own data and text come from: copies that players take from the game and publish on GitHub.
// PokeMiners, used until December 2026, had fallen four months behind (its data) and six (its text). These two change within
// days of the game. If either stops too (the daily refresh opens an issue after 45 days), only this file should need to change.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The game's data ("game master"): evolutions, gender rules, sizes, forms. In the same layout as PokeMiners'. */
const DATA = 'https://raw.githubusercontent.com/alexelgt/game_masters/master/';
export const GAME_MASTER = `${DATA}GAME_MASTER.json`;
/** When that copy was made: { "uploadTime": "<milliseconds>" }. */
export const GAME_MASTER_TIME = `${DATA}timestamp.json`;

/** The game's text, as it ships with the app. By our name for the language (LANGUAGES in terms-lib.mjs). */
const TEXT_REPO = 'sora10pls/holoholo-text';
const TEXT = `https://raw.githubusercontent.com/${TEXT_REPO}/HEAD/Release/`;
export const TEXT_FILES = {
  english: 'English/en-us',
  spanish: 'Spanish/es-es',
  latinamericanspanish: 'Latin American Spanish/es-mx',
  brazilianportuguese: 'Brazilian Portuguese/pt-br',
  german: 'German/de-de',
  french: 'French/fr-fr',
  italian: 'Italian/it-it',
  japanese: 'Japanese/ja-jp',
  korean: 'Korean/ko-kr',
  chinesetraditional: 'Traditional Chinese/zh-tw',
  thai: 'Thai/th-th',
  russian: 'Russian/ru-ru',
  indonesian: 'Indonesian/id-id',
  hindi: 'Hindi/hi-in',
  turkish: 'Turkish/tr-tr',
};
export const textUrl = (language) => TEXT + encodeURI(`${TEXT_FILES[language]}_raw.json`);

/**
 * When that text last changed, in milliseconds, or '' if it can't be read. It has no timestamp file, so this asks git:
 * the project's history without its files (about a megabyte). Only Release counts, as that is what we read.
 */
export function textTime(repo = `https://github.com/${TEXT_REPO}`) {
  const dir = mkdtempSync(join(tmpdir(), 'game-text-'));
  try {
    execFileSync('git', ['clone', '-q', '--bare', '--filter=blob:none', repo, dir], { timeout: 120_000 });
    const seconds = execFileSync('git', ['-C', dir, 'log', '-1', '--format=%ct', '--', 'Release'], { encoding: 'utf8', timeout: 60_000 }).trim();
    return seconds && Number(seconds) * 1000;
  } catch { return ''; } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** A download as JSON, or an error that names it: a missing file must stop a rebuild, not leave something out of it. */
export async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}
