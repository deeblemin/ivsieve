/* The word check panel: loaded the first time it opens, so the main script stays small. The page hands it what it
   needs to know about the player's words through init(). */
import { LANGUAGES, TYPES_AT_ONCE, VERIFIED, WORD_INFO, langName, samplesFor, translateWith, wordsFor } from './i18n';
import { paint } from './paint';
import { answerOf, type Answer, type WordStore } from './wordCheck';

export interface PanelPage {
  words: () => Record<string, string>;
  wallAsk: () => string | null;
  lang: () => string;
  askNow: () => string[];
  /** Words the setup doesn't use: offered to check, to help others, without holding back any strings. */
  extraNow: () => string[];
  readWords: () => WordStore;
  wordIn: (lang: string, w: string) => string;
  meaningOf: (w: string) => string;
  wordNames: (lang: string, ws: string[]) => string;
  isFix: (lang: string, w: string) => boolean;
  /** The words that hold the strings back. */
  needed: () => string[];
  ready: () => boolean;
  /** Every word answered on this device (trusted defaults aside): only then can the player report that they work. */
  allChecked: () => boolean;
  leftText: () => string;
  hasFixes: () => boolean;
  reportUrl: (lang: string) => string;
  reportWorksHtml: (lang: string, ready: boolean) => string;
  canTrust: (lang: string) => boolean;
  isTrusted: (lang: string) => boolean;
  closed: () => void;
}
let p: PanelPage;
export const init = (page: PanelPage) => { p = page; };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const ANSWERS: [Answer, string][] = [['ok', 'Finds what it says'], ['wrong', 'Finds nothing or the wrong ones'], ['none', "I don't own any"]];
export const sampleIn = (lang: string, text: string) => { try { return translateWith(text, wordsFor(lang, p.words())); } catch (e) { return `(${(e as Error).message})`; } };
/** The searches that check a word, each with a copy button; for a word with a hyphen or space, a note on its range search. */
export const samplesOf = (lang: string, w: string) => (w === ALL_TYPES ? [TYPES_AT_ONCE] : samplesFor(w, p.wordIn(lang, w)));
/** Stands for every type's word together, in the copy button of the search that checks them all. */
const ALL_TYPES = 'types';
function samplesHtml(lang: string, w: string): string {
  const all = samplesOf(lang, w), base = WORD_INFO[w]?.samples ?? [w];
  const html = all.map((t, i) => `<span class="w-sample"><code translate="no" class="mini" data-wsample="${w}|${i}">${esc(sampleIn(lang, t))}</code><button type="button" class="ghost" data-wcopy="${w}|${i}" aria-label="Copy the search for ${esc(p.meaningOf(w))}">Copy</button></span>`).join(' ');
  const extra = all.slice(base.length);
  return extra.length ? `${html}<span class="meta w-range">Also search ${extra.map((t) => `<code translate="no">${esc(sampleIn(lang, t))}</code>`).join(', ')}: ${extra.length === 1 ? 'it' : 'each'} should find Pokémon with 0 or 1 of what the first search asks for. The strings use ranges like this.</span>` : html;
}
function wordRowInner(lang: string, w: string): string {
  const info = WORD_INFO[w], words = p.words();
  const a = answerOf(p.readWords(), lang, w, p.wordIn(lang, w));
  const base = LANGUAGES[lang].terms[w] ?? '';
  return `<legend>${esc(p.meaningOf(w))}</legend>
    <p class="w-samples">${samplesHtml(lang, w)}</p>
    <p class="meta">Should find: ${esc(info?.finds ?? p.meaningOf(w))}</p>
    <div class="w-answers">${ANSWERS.map(([v, label]) => `<label><input type="radio" name="wa-${w}" value="${v}" data-wans="${w}"${a === v ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div>
    <div class="word-fix"${a === 'wrong' || words[w] ? '' : ' hidden'}>
      <label>The word that works in my game<input data-word="${w}" value="${esc(words[w] ?? '')}" placeholder="${esc(base)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="meta">Changing the word asks about it again. Not sure which word is right? Compare it with English below. Or leave it for later: strings that use it wait until it's fixed.</p>
    </div>
    ${lang === 'english' ? '' : compareHtml(lang, w, a === 'wrong')}`;
}

/* Comparing one word with English: the same search in both game languages must find the same number. Counts are kept
   for this tab's session (switching the game's language means leaving the browser, and a phone may reload the page). */
const COMPARE_KEY = 'ivsieve-compare';
const compareCounts: Record<string, string> = (() => {
  try { const v = JSON.parse(sessionStorage.getItem(COMPARE_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k.length < 120 && typeof x === 'string' && /^\d{0,7}$/.test(x))) as Record<string, string> : {}; } catch { return {}; }
})();
/** The count's key: the other language's side is tied to the word in use, so a new word starts a new count. */
const compareKey = (who: string, w: string, i: number) => (who === 'en' ? `en|${w}|${i}` : `${who}|${w}|${i}|${p.wordIn(who, w)}`);
/** A count typed in a compare box ("who|word|sample"), kept for the session. */
export function setCount(at: string, value: string) {
  const [who, w, i] = at.split('|');
  compareCounts[compareKey(who, w, +i)] = value.replace(/\D/g, '').slice(0, 7);
  try { sessionStorage.setItem(COMPARE_KEY, JSON.stringify(compareCounts)); } catch { /* ignore */ }
  redraw();
}
/** How a pair of counts compares. Two zeros prove nothing: an unknown word finds nothing too. */
function pairMark(w: string, a: string | undefined, b: string | undefined): string {
  if (!a || !b) return '';
  if (a !== b) return '<span class="bad-mark">✗ different: this word is wrong</span>';
  if (+a === 0) return '<span class="meta">– none to compare</span>';
  // Same counts are strong evidence, not proof, and a word's answer decides a protection: it stays the player's tap.
  const done = answerOf(p.readWords(), p.lang(), w, p.wordIn(p.lang(), w)) === 'ok';
  return `<span class="ok-mark">✓ Same count.</span>${done ? ' <span class="meta">Marked as working.</span>' : ` <button type="button" class="ghost small" data-cmark-ok="${w}">Mark as working</button>`}`;
}
function compareHtml(lang: string, w: string, open: boolean): string {
  const rows = samplesOf(lang, w).map((t, i) => {
    const a = compareCounts[compareKey('en', w, i)], b = compareCounts[compareKey(lang, w, i)];
    const box = (who: string, v: string | undefined, name: string) => `<input class="count" inputmode="numeric" pattern="[0-9]*" data-ccount="${who}|${w}|${i}" value="${esc(v ?? '')}" placeholder="count" aria-label="${esc(p.meaningOf(w))}: how many in ${esc(name)}">`;
    return `<div class="lc-pair">
      <div><span class="meta">English</span><code translate="no" class="mini">${esc(t)}</code><button type="button" class="ghost" data-ccopy="${w}|${i}">Copy</button>${box('en', a, 'English')}</div>
      <div><span class="meta">${esc(langName(lang))}</span><code translate="no" class="mini" data-wsample="${w}|${i}">${esc(sampleIn(lang, t))}</code><button type="button" class="ghost" data-wcopy="${w}|${i}">Copy</button>${box(lang, b, langName(lang))}</div>
      <p class="meta" data-cmark="${w}|${i}">${pairMark(w, a, b)}</p></div>`;
  }).join('');
  return `<details class="w-compare"${open ? ' open' : ''}><summary>Compare with English</summary>
    <p class="meta">Switch your game to English, run the English search and type how many it finds. Switch back and do the same with the other one. Different counts mean the word is wrong: try another above until the counts match.</p>${rows}</details>`;
}
/** A way to answer several words of one kind at once, after a yes. The types have one search that checks all of them. */
function bulkHtml(lang: string, g: string, rows: string[]): string {
  const ws = rows.filter((w) => !answerOf(p.readWords(), lang, w, p.wordIn(lang, w)) && !p.isFix(lang, w));
  const types = g === 'Types', search = sampleIn(lang, TYPES_AT_ONCE);
  const all = types && rows.length > 1 ? `<div class="w-once"><p>Check them all at once: this search should find <b>nothing</b>, because every fast attack has one of these types.</p>
    <code translate="no" class="mini">${esc(search)}</code><button type="button" class="ghost" data-wcopy="${ALL_TYPES}|0" aria-label="Copy the search for all types">Copy</button>
    <p class="meta">If it finds any, look at the type of their fast attack: the word for that type is wrong. Fix it below.</p></div>` : '';
  const many = ws.length > 1;
  const ask = many && p.wallAsk() === g ? `<div class="wall-ask" role="group" aria-label="Mark these as working?"><p>${types ? 'Only if the search above found nothing in your game.' : `Only if you've searched each of these in your game and it found what it should: ${esc(p.wordNames(lang, ws))}.`}</p><div class="row"><button type="button" class="ghost" data-wall-yes="${esc(g)}">Yes, they all work</button><button type="button" class="ghost" data-wall-no>Cancel</button></div></div>` : '';
  return `<div class="w-group"><h4>${esc(g)}</h4>${many ? `<button type="button" class="ghost" data-wall="${esc(g)}" aria-label="Mark ${ws.length} ${esc(g)} words as working">Mark ${ws.length} as working</button>` : ''}</div>${all}${ask}`;
}
/** Where each word is listed (to check, or under the checked ones), kept while the panel is open so a row never moves away
 * from the finger that just answered it. What a row says always follows the answers as they are now. */
let layout = { of: '', open: new Set<string>(), need: [] as string[] };
/** The answers and words last drawn: others mean they were changed elsewhere. */
let drawnFrom = '';
const answersNow = () => JSON.stringify([p.readWords()[p.lang()], p.words()]);
function layOut(lang: string, ask: string[], again: boolean) {
  const of = JSON.stringify([lang, ask]);
  if (!again && layout.of === of) return;
  const store = p.readWords();
  layout = { of, need: p.needed(), open: new Set(ask.filter((w) => { const a = answerOf(store, lang, w, p.wordIn(lang, w)); return !a || a === 'wrong'; })) };
}
function wordRowsHtml(lang: string, again: boolean): string {
  const ask = p.askNow();
  layOut(lang, ask, again);
  const groups = [...new Set(ask.map((w) => WORD_INFO[w]?.group ?? 'Other'))];
  const isOpen = (w: string) => layout.open.has(w);
  const isDone = (w: string) => !isOpen(w);
  const { need } = layout; // these hold the strings back: first, whatever their kind
  const open = ask.filter(isOpen), first = need.filter(isOpen).length < open.length ? need.filter(isOpen) : [];
  const rows = (ws: string[]) => ws.map((w) => `<fieldset class="word-row" data-key="${w}" data-wrow="${w}">${wordRowInner(lang, w)}</fieldset>`).join('');
  const inGroup = (g: string, ws: string[]) => ws.filter((w) => (WORD_INFO[w]?.group ?? 'Other') === g);
  const section = (pick: (w: string) => boolean) => groups.map((g) => {
    const ws = inGroup(g, ask).filter((w) => pick(w) && !first.includes(w));
    return ws.length ? `${pick === isDone ? `<h4>${esc(g)}</h4>` : bulkHtml(lang, g, ws)}${rows(ws)}` : '';
  }).join('');
  const done = ask.filter(isDone).length;
  const types = inGroup('Types', first);
  const lead = first.length ? `<h4>Needed for your strings</h4>${rows(first.filter((w) => !types.includes(w)))}${types.length ? bulkHtml(lang, 'Types', types) + rows(types) : ''}<h4>Optional</h4>` : '';
  return `${lead}${section(isOpen)}${done ? `<details class="checked-words"${done === ask.length ? ' open' : ''}><summary>Show ${done} checked ${done === 1 ? 'word' : 'words'}</summary>${section(isDone)}</details>` : ''}${extrasHtml(lang)}`;
}
/** The words this setup doesn't use, closed at the end: for players who'd like to check every word for others. */
function extrasHtml(lang: string): string {
  const extra = p.extraNow(), store = p.readWords();
  if (!extra.length) return '';
  const left = extra.filter((w) => { const a = answerOf(store, lang, w, p.wordIn(lang, w)); return !a || a === 'wrong'; }).length;
  const groups = [...new Set(extra.map((w) => WORD_INFO[w]?.group ?? 'Other'))];
  const rows = groups.map((g) => `<h4>${esc(g)}</h4>${extra.filter((w) => (WORD_INFO[w]?.group ?? 'Other') === g).map((w) => `<fieldset class="word-row" data-key="${w}" data-wrow="${w}">${wordRowInner(lang, w)}</fieldset>`).join('')}`).join('');
  return `<details class="checked-words" id="extra-words"><summary>Help check the rest (${extra.length} more${left < extra.length ? `, ${left} left` : ''})</summary>
    <p class="hint">Your setup doesn't use these, so they never hold back your strings. Checking them helps players who need them: they're included when you report that the words work.</p>${rows}</details>`;
}

/** For a language someone checked word by word on a device: use its default words without checking each here. */
function trustHtml(lang: string): string {
  if (!p.canTrust(lang)) return '';
  return p.isTrusted(lang)
    ? `<div class="trust"><p class="hint">You're using ${esc(langName(lang))}'s default words without checking them on this device (they were checked on a device by others, ${esc(VERIFIED[lang])}). Changed words are still checked here.</p><button type="button" class="ghost" data-trust="off">Check them on this device instead</button></div>`
    : `<div class="trust"><p class="hint">These default words were checked word by word on a device by others (${esc(VERIFIED[lang])}). You can use them without checking each one here; any changed word is still checked.</p><button type="button" class="ghost" data-trust="on">Use without checking</button></div>`;
}
/** Everything the panel shows, from the words and answers as they are now. again: list the words afresh, answered ones last. */
function panelHtml(lang: string, again: boolean): string {
  return `<div class="wp-head"><h2 id="word-panel-h">Check words in ${esc(langName(lang))}</h2><button type="button" id="words-done">Done</button></div>
    ${lang === 'english' ? '<p class="hint">Optional in English: these words were checked on a device. Check any you doubt, and fix one if the game has changed it. A changed word must be checked before strings use it.</p>' : ''}
    <p class="hint">With your game set to ${esc(langName(lang))}, paste each search and compare what it finds with what it should find: check that some you know are there, and that nothing else is. Own some but the search shows nothing? The word is wrong. Words you already use in the game can be marked straight away.${p.canTrust(lang) ? '' : ' Each answer is saved on this device, so this is needed once.'}</p>
    ${trustHtml(lang)}
    <p class="meta" id="words-left" role="status">${esc(p.leftText())}</p>
    <div class="word-rows" id="word-rows">${wordRowsHtml(lang, again)}</div>
    <p class="meta" id="words-reset-wrap"${p.hasFixes() ? '' : ' hidden'}><button type="button" class="ghost" id="words-reset">Use the default words again</button></p>
    <p class="meta">Found a word that's wrong? <a id="report-fix" href="${esc(p.reportUrl(lang))}" target="_blank" rel="noopener">Report a fix</a> so it can be corrected for everyone (opens GitHub).<span id="report-works-wrap">${p.reportWorksHtml(lang, p.allChecked())}</span></p>
    <p><button type="button" id="words-done-2">Done</button></p>`;
}
/** The one way the panel is drawn. fresh: as when it opens, so nothing typed or opened there is kept. */
function drawPanel(dlg: HTMLElement, fresh: boolean, again = fresh) {
  drawnFrom = answersNow();
  paint(dlg, panelHtml(p.lang(), again), fresh);
}
/** After anything changes while the panel is open. Answers given in another tab also move their rows; the player's own don't. */
export function redraw() {
  const dlg = document.getElementById('word-panel') as HTMLDialogElement | null;
  if (dlg?.open) drawPanel(dlg, false);
}
export function follow() {
  const dlg = document.getElementById('word-panel') as HTMLDialogElement | null;
  if (dlg?.open) drawPanel(dlg, false, drawnFrom !== answersNow());
}
export const PANEL_KEY = 'ivsieve-wordcheck-open';
/** The word check, in a full-screen panel: only open while checking, so This device stays short. */
export function openWordPanel(focusFirst = true) {
  const lang = p.lang();
  let dlg = document.getElementById('word-panel') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'word-panel';
    dlg.className = 'word-panel';
    dlg.setAttribute('aria-labelledby', 'word-panel-h');
    dlg.addEventListener('close', p.closed);
    document.body.append(dlg);
  }
  drawPanel(dlg, true);
  if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
  document.documentElement.classList.add('panel-open'); // the page behind stays put while the panel scrolls
  try { sessionStorage.setItem(PANEL_KEY, lang); } catch { /* ignore */ }
  const first = dlg.querySelector('[data-wans]') as HTMLElement | null;
  if (focusFirst && first && !p.ready()) first.focus(); else (dlg.querySelector('#words-done') as HTMLElement | null)?.focus();
}
