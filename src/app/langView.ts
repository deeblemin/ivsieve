/* Game language, under This device: the picker, and what is left to check. */
import { confirmedWords, isTrusted, readWords } from './device';
import { esc, opt } from './dom';
import { langNote, langNow, meaningOf } from './gameLang';
import { langName, LANGUAGES, phoneLang, VERIFIED, WORD_LIST } from './i18n';
import { reportWorksUrl } from './reports';
import { state } from './session';
import { changedSince, standing } from './wordCheck';
import { askNow, langStanding, leftText, progress } from './wordsNeeded';

export function langHtml(): string {
  const lang = langNow();
  const options = Object.entries(LANGUAGES).filter(([, l]) => !l.blocked).map(([c, l]) => opt(c, esc(langStatus(c).label), lang)).join('');
  const other = lang !== 'english';
  return `<details class="lang-box"${other ? ' open' : ''}><summary><span>Game language <span class="meta nowrap">${esc(langName(lang))}</span></span></summary>
    <p class="hint">${esc(langStatus(lang).intro)}</p>
    <label>Language of my game (all setups on this device)<select id="o-lang">${options}</select></label>
    ${lang === 'english' && phoneLang(navigator.language || '') ? `<p class="hint" id="lang-suggest">Your phone is set to ${esc(langName(phoneLang(navigator.language)!))}. Is your game too? <button type="button" class="ghost small" data-lang-pick="${phoneLang(navigator.language)}">Use ${esc(langName(phoneLang(navigator.language)!))}</button></p>` : ''}
    ${langStatus(lang).regional ? `<p class="hint" id="lang-region">${esc(langStatus(lang).regional)}</p>` : ''}
    ${langNote ? `<p class="hint" id="lang-note">${esc(langNote)}</p>` : ''}
    ${other ? `<p class="hint">Species names follow your game language${lang === 'chinesetraditional' ? ' (type them in Traditional Chinese, as the game writes them)' : ''}; the rest of the page is in English.</p>` : ''}
    ${other ? langDetailHtml(lang) : englishDetailHtml()}
  </details>`;
}

/** One source for how a game language stands, read by the picker, the Game language box and the word check, so they
 * never disagree. `regional`: for a language with a regional twin, which one this is and how to tell them apart. */
function langStatus(lang: string) {
  const name = langName(lang), verified = lang === 'english' ? '' : VERIFIED[lang] ?? '';
  const here = lang !== 'english' && !verified && standing(readWords(), lang, confirmedWords(lang), askNow()).ready;
  const label = lang === 'english' ? name : verified ? `${name} ✓` : here ? `${name} ✓ (checked here)` : `${name} (check words first)`;
  const intro = lang === 'english' ? 'The game only reads search words in its own language: choose the one your game is set to.'
    : verified ? `The game only reads search words in its own language. ${name}'s words were checked word by word on a device (${verified}), so checking them in your game is optional. A word you change is always checked.`
    : 'The game only reads search words in its own language. A wrong word could let a protected Pokémon be selected, so each word is checked once in your game.';
  return { label, intro, regional: regionalNote(lang) };
}

/** "Español (España)" and "Español (Latinoamérica)" share a name before the brackets but not their words: say which game
 * this one is for, and the first protection word that tells them apart. */
function regionalNote(lang: string): string {
  const base = (c: string) => langName(c).replace(/\s*\(.*$/, '');
  const twin = Object.keys(LANGUAGES).find((c) => c !== lang && !LANGUAGES[c].blocked && base(c) === base(lang));
  if (!twin || base(lang) === langName(lang)) return '';
  const mine = LANGUAGES[lang].terms, theirs = LANGUAGES[twin].terms;
  const tell = WORD_LIST.find(([w]) => theirs[w] && theirs[w] !== mine[w]);
  const region = /\((.*)\)/.exec(langName(lang))?.[1] ?? '';
  return `For games set to ${base(lang)} (${region}).${tell ? ` If your game calls ${tell[1]} Pokémon “${theirs[tell[0]]}”, choose ${langName(twin)}.` : ''}`;
}

function englishDetailHtml(): string {
  const st = langStanding();
  return `<p class="${st.ready ? 'hint' : 'warn'}" id="words-status">${esc(leftText())}</p>
    <p class="hint">If the game changes a word, you can check it here, use a word that works, and report it.</p>
    <p><button type="button" class="ghost" id="words-open">Check or fix words</button></p>`;
}

function langDetailHtml(lang: string): string {
  const verified = VERIFIED[lang];
  const st = langStanding();
  const easy = isTrusted(lang) && st.ready; // used like English: nothing to celebrate or warn about
  return `${verified ? '' // the box's intro says so (langStatus)
      : st.ready
        ? `<p class="hint">You've checked these ${esc(LANGUAGES[lang].name)} words in your game. The site doesn't list them as confirmed yet.${progress().ready ? ` <a href="${esc(reportWorksUrl(lang))}" target="_blank" rel="noopener">Report that they work</a> so others can rely on them too.` : ''}</p>`
        : `<p class="warn">These ${esc(LANGUAGES[lang].name)} words aren't confirmed in the game yet. Check every word before you transfer anything.</p>`}
    ${changedHtml(lang)}
    <p class="${easy ? 'hint' : st.ready ? 'ok' : 'warn'}" id="words-status">${st.ready && !easy ? '✓ ' : ''}${esc(leftText())}</p>
    <p><button type="button" class="${st.ready ? 'ghost' : ''}" id="words-open">${easy ? 'Check or fix words' : st.ready ? 'Review words' : 'Check words'}</button></p>`;
}

/** Built-in words that changed since the player answered for them, with the choice to keep the word they checked. */
export function changedHtml(lang: string): string {
  const changes = changedSince(readWords(), lang, state.words, askNow());
  if (!changes.length) return '';
  return `<div class="word-change"><p class="warn">Since you checked ${esc(langName(lang))} on this device, the default ${changes.length === 1 ? 'word' : 'words'} changed: ${changes.map((c) => `${esc(meaningOf(c.w))} was "${esc(c.was)}", now "${esc(c.now)}"`).join('; ')}. This happens after a game update, or when a word is corrected from players' reports.</p>
    <p class="hint">Check the new ${changes.length === 1 ? 'word' : 'words'} under This device. If the old one still works in your game, you can go back to it, but check it again first: an update can stop an old word working.</p>
    <button type="button" class="ghost" data-keep-checked>Use my old ${changes.length === 1 ? 'word' : 'words'} (check again)</button></div>`;
}
