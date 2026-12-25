/* Links that open a pre-filled report on GitHub. */
import { readWords } from './device';
import { esc } from './dom';
import { LANGUAGES, TERMS_BUILT, wordsFor } from './i18n';
import { state } from './session';
import { encodeState } from './state';
import { answerOf, type Answer } from './wordCheck';
import { askNow, extraNow } from './wordsNeeded';

const REPO = 'https://github.com/deeblemin/ivsieve';
/** A pre-filled issue for a problem the page caught itself: the settings link and details to reproduce it. */
export function failureReportUrl(title: string, detail: string[]): string {
  const build = new URL(import.meta.url).pathname.split('/').pop();
  const body = [`What happened: ${title}.`, '', `Settings: ${location.href.split(/[?#]/)[0]}#s=${encodeState(state)}`, `Build: ${build}`, `Browser: ${navigator.userAgent}`, '', 'Details:', ...detail.map((d) => `- ${d}`), '', 'Anything else you did just before:'].join('\n');
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 6000))}`;
}

export function reportUrl(lang: string): string {
  const base = LANGUAGES[lang].terms;
  const fixes = Object.entries(state.words).filter(([w, v]) => base[w] !== undefined && base[w] !== v);
  const body = [`Language: ${LANGUAGES[lang].name} (${lang})`, '', fixes.length ? 'Words that work in my game:' : 'Which word is wrong, and what works instead:',
    ...fixes.map(([w, v]) => `- ${w}: "${base[w]}" should be "${v}"`), '', 'Checked in my game, word by word: yes / no', 'Device: Android / iPhone / iPad'].join('\n');
  return `${REPO}/issues/new?title=${encodeURIComponent(`Word fix for ${LANGUAGES[lang].name}`)}&body=${encodeURIComponent(body)}`;
}

/** An issue saying which words worked in the player's game, and which they couldn't test (they own none). */
export function reportWorksUrl(lang: string): string {
  const store = readWords(), words = wordsFor(lang, state.words);
  const ask = askNow();
  const by = (s: Answer) => ask.filter((w) => answerOf(store, lang, w, words[w]) === s);
  const extra = (s: Answer) => extraNow().filter((w) => answerOf(store, lang, w, words[w]) === s);
  const body = [`Language: ${LANGUAGES[lang].name} (${lang})`, `Site words from: ${TERMS_BUILT}`, '',
    'Found what they should in my game:', ...by('ok').map((w) => `- ${w}: "${words[w]}"`), '',
    "Couldn't test (I own none):", ...(by('none').length ? by('none').map((w) => `- ${w}: "${words[w]}"`) : ['- (none)']), '',
    ...(extra('ok').length || extra('none').length ? ['Also checked, though my setup doesn\'t use them:', ...extra('ok').map((w) => `- ${w}: "${words[w]}"`), ...extra('none').map((w) => `- ${w}: "${words[w]}" (couldn't test, I own none)`), ''] : []),
    'Game version (Settings, at the bottom): ', 'Device: Android / iPhone / iPad'].join('\n');
  return `${REPO}/issues/new?title=${encodeURIComponent(`Words checked for ${LANGUAGES[lang].name}`)}&body=${encodeURIComponent(body)}`;
}

export const reportWorksHtml = (lang: string, ready: boolean) => (ready ? ` Every word checked? <a id="report-works" href="${esc(reportWorksUrl(lang))}" target="_blank" rel="noopener">Report that they work</a>, so others can rely on them too.` : '');
