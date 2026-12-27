/* The word check and the panel for several setups: each loaded the first time it opens, and told what it needs to know. */
import { family } from './beforeCopying';
import { cardSummary } from './cardText';
import { copyText } from './copyText';
import { canTrust, confirmedWords, isTrusted, readDeviceLang, readWords } from './device';
import { $, announce } from './dom';
import { badWords, langNow, meaningOf, setLangNote } from './gameLang';
import { renderOpts } from './options';
import { clashingSetups } from './plan';
import { reportUrl, reportWorksHtml } from './reports';
import { adding, englishName, page, save, saveNow, setAdding, speciesName, state, store } from './session';
import { addSent, addShown, flushRename } from './setupBar';
import { isUntouchedExample } from './setups';
import { lookUpTyped } from './speciesBox';
import { buildId, reloadIfStale, STALE_KEY, type StaleWhere } from './stale';
import { linksIn, linkValue } from './state';
import { tell } from './undo';
import { askNow, extraNow, hasFixes, isFix, langStanding, leftText, progress, wordIn, wordNames } from './wordsNeeded';
import { longLink } from './zip';

/** The word check's own code, loaded the first time it opens. */
type Panel = typeof import('./wordPanel');
export let panel: Panel | null = null;
export function withPanel(f: (m: Panel) => void) {
  if (panel) return f(panel);
  import('./wordPanel').then((m) => {
    m.init({
      words: () => state.words, wallAsk: () => wallAsk, lang: langNow, askNow, extraNow, readWords, wordIn, meaningOf, wordNames, isFix,
      needed: () => [...langStanding().open, ...langStanding().wrong], ready: () => langStanding().ready, allChecked: () => progress().ready, leftText, hasFixes, reportUrl, reportWorksHtml,
      canTrust, isTrusted, closed: closedWordPanel,
    });
    panel = m;
    f(m);
  }, () => { if (!reloadIfStale('words')) tell("Couldn't load the word check. Check your connection and try again."); });
}

/** The word group whose "Mark as working" is waiting for a yes (in a language not checked on a device). */
export let wallAsk: string | null = null;
export const openWordPanel = (focusFirst = true) => { dropTyped(); withPanel((m) => m.openWordPanel(focusFirst)); };
export function closeWordPanel() {
  const dlg = document.getElementById('word-panel') as HTMLDialogElement | null;
  if (!dlg?.open) return;
  if (typeof dlg.close === 'function') dlg.close(); else { dlg.removeAttribute('open'); closedWordPanel(); }
}

function closedWordPanel() {
  document.documentElement.classList.remove('panel-open');
  dropTyped();
  try { sessionStorage.removeItem('ivsieve-wordcheck-open'); } catch { /* ignore */ }
  renderOpts();
  (document.getElementById('words-open') as HTMLElement | null)?.focus();
}

/** Words typed in the word check that can't be read go when it closes or is drawn afresh: they would hold the strings back out of sight. */
function dropTyped() { if (badWords.size) { badWords.clear(); page.refresh(); } }
/** What the page and the open word check say about the words, from the answers as they are now. */
export function refreshWords() {
  const status = document.getElementById('words-status');
  if (status) { const ready = langStanding().ready, en = langNow() === 'english' || isTrusted(langNow()); status.className = ready ? (en ? 'hint' : 'ok') : 'warn'; status.textContent = `${ready && !en ? '✓ ' : ''}${leftText()}`; }
  panel?.redraw();
}

/** After reloadIfStale() has loaded the page again: back to where the player was, with a note saying why the page reloaded. */
export function returnAfterReload() {
  let r: { t?: number; where?: StaleWhere; y?: number; back?: boolean; build?: string; typed?: [number, string] | null } | null = null;
  try { r = JSON.parse(sessionStorage.getItem(STALE_KEY) ?? 'null'); } catch { /* ignore */ }
  if (!r || r.back || Date.now() - +(r.t ?? 0) > 60_000) return;
  try { sessionStorage.setItem(STALE_KEY, JSON.stringify({ ...r, back: true })); } catch { /* ignore */ }
  const note = r.build === buildId() ? 'The page was loaded again: part of it had not arrived.' : 'Updated to the latest version.';
  if (r.where === 'lang') {
    setLangNote(note);
    renderOpts();
    const box = document.querySelector('.lang-box') as HTMLDetailsElement | null;
    // A name was typed before its language was chosen: back to it, to look it up now.
    if (r.typed && lookUpTyped(...r.typed)) window.scrollTo(0, +(r.y ?? 0));
    else if (box) { box.open = true; box.scrollIntoView({ block: 'start' }); (document.getElementById('o-lang') as HTMLElement | null)?.focus({ preventScroll: true }); }
  } else {
    window.scrollTo(0, +(r.y ?? 0));
    if (r.where === 'words') openWordPanel();
  }
  announce(note);
}

/* ---------- several setups ---------- */
/** Nothing here says what this player's game language is: no setup of their own, and the language the page starts with. */
const newHere = () => (!store || isUntouchedExample(store)) && state.lang === 'english' && !Object.keys(state.words).length;
/** Copying and adding several setups: its own code, loaded the first time it is needed. */
type Bulk = typeof import('./bulkPanel');
export let bulk: Bulk | null = null;
export function withBulk(f: (m: Bulk) => void) {
  if (bulk) return f(bulk);
  import('./bulkPanel').then((m) => {
    m.init({
      store: () => store, lang: () => ({ chosen: !newHere() && !!readDeviceLang()?.chosen, lang: state.lang, words: state.words }), wordsFor: confirmedWords, speciesName, englishName, summary: cardSummary, family, clashes: (st, others) => clashingSetups(st, others, false),
      address: () => location.href.split(/[?#]/)[0],
      copy: (text, b, copied, failed) => copyText(text, b, 'Copied ✓', copied, undefined, failed),
      add: addSent, addShown,
      closed: (mode, added) => {
        const byAddress = adding;
        if (adding) { setAdding(false); save(); }
        if (!added) (byAddress ? $('#app') : document.getElementById({ copy: 'bulk-copy', add: 'link-in', shown: 'shared-keep' }[mode]))?.focus({ preventScroll: byAddress });
      },
    });
    bulk = m;
    f(m);
  }, () => {
    if (reloadIfStale('page')) return;
    tell(`Couldn't ${adding ? 'open the setups in this link. Check your connection, then open the link' : 'load this part of the page. Check your connection, then try'} again.`);
    if (adding) { setAdding(false); save(); } // the page goes on without them, so its address is its own again
  });
}

/** Opens a pasted link the way tapping it would (the page reloads with it, so a link to a new setup gets the usual note). */
export function openPastedLink() {
  const input = document.getElementById('link-in') as HTMLTextAreaElement | null;
  const err = document.getElementById('link-err');
  const text = input?.value ?? '', links = linksIn(text), several = links.length > 1 || links[0]?.kind === 'b';
  let value: string | null = links[0]?.value ?? linkValue(text);
  if (value && links[0]?.kind === 'z') try { value = longLink(value); } catch { value = null; }
  if (!several && (!value || !linkValue(value))) { if (err) err.hidden = false; announce("That isn't a link to an IV Sieve setup."); input?.focus(); return; }
  if (err) err.hidden = true;
  flushRename();
  if (several) { saveNow(); return withBulk((m) => m.openAdd(links)); }
  scrollTo(0, 0); // where the note about it is: the browser comes back to where the page was
  // Only the part after "#" changes, which on its own doesn't reload the page: reload it.
  history.replaceState(null, '', `${location.pathname}#s=${value}`);
  location.reload();
}

export function setWallAsk(v: typeof wallAsk) { wallAsk = v; }
