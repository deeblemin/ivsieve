/* The page itself: draws it, answers every input, tap and change made in another tab, and starts it. What it is made of is in app/. */
import './style.css';
import { startAnalytics } from './app/analytics';
import { borrowedText, borrowNow, fullTagSearch, keptNow, renderTagNames, tagRisks, tagsToAsk } from './app/beforeCopying';
import { barAway, jumpToStrings } from './app/bottomBar';
import { compute } from './app/build';
import { evoChoices, room, sortedAsEvolutions } from './app/cardNotes';
import { cardOpen, isOpen, moreOpen, pinCards } from './app/cardState';
import { listNames, spreadsFor } from './app/cardText';
import { notes, renderTargets, setNote, showCard, toggleLeague } from './app/cardView';
import { dropRules, setSpecies } from './app/cards';
import { acceptChange, knowGuards, noteCopy } from './app/copies';
import { copyText } from './app/copyText';
import {
  CAP_KEY, CHECK_HERE_KEY, confirmedWords, LANG_KEY, LEN_KEY, ONLY_KEY, onlyThese, readDeviceLang, readWords, setTrusted, tagNames, underCap, writeDeviceLang,
  writeDeviceLen, writeWords,
} from './app/device';
import { $, announce, esc, focusQuietly, markField, UNFINISHED_MS } from './app/dom';
import { askLeagues } from './app/evolve';
import { boundProblem, BOUNDS, daysProblem, halfWidth } from './app/fields';
import { badWords, langNow, leavingLang, namesWait, relabelSetups, setLangNote, setNamesWait, setWords } from './app/gameLang';
import { langName, usableLang, VERIFIED } from './app/i18n';
import { ivCheck, ivChecks, keeperTable } from './app/ivCheck';
import { forAll, loadAll } from './app/kind';
import { lowerFirst, unprotected } from './app/linkSafety';
import {
  canaryTerms, daysBad, daysText, lenCustom, maxBad, renderOpts, renderSession, setDays, setDaysBad, setExtra, setExtraBad, setFreshBefore, setLenCustom, setMaxBad,
  setStars, takeExtra,
} from './app/options';
import { bulk, closeWordPanel, openPastedLink, openWordPanel, panel, refreshWords, returnAfterReload, setWallAsk, wallAsk, withBulk, withPanel } from './app/panels';
import { byId, lend, findSpecies } from './app/plan';
import { feedbackUrl } from './app/reports';
import { markStale, noStrings, show } from './app/results';
import {
  adding, address, connect, deletedName, deviceLen, drafts, englishName, freshRunsOut, keptName, langKey, langSeen, LINK, linkNote, noteSaid, opened, openId,
  openSetup, persist, save, savedKey, saveLeaving, saveNow, see, seenKey, seenRev, setAskFresh, setBrokenLink, setDeletedName, setDrafts, setFirstVisit, setKeptName,
  setLangSeen, setLinkNote, setSavedKey, setSharedPending, setState, setStore, setView, sharedPending, shareLink, slot, speciesName, state, store,
} from './app/session';
import {
  clearOpenSetup, deleteOpenSetup, fixesBefore, fixesLost, flushRename, followChoice, newSetup, renameTimer, renderSetupBar, restoreOwnLang, setConfirmReplace, setFixesBefore,
  setRenameTimer, switchKind,
} from './app/setupBar';
import { KEYS, readStore, sayFresh } from './app/setupStore';
import { byId as setupById, canonical, MAX_SETUPS, reconcile } from './app/setups';
import { isRead, listenToSpeciesBoxes, lookUpTyped, madeTogether, midWord, namesMissing, pickSpecies, setRestoringFocus, setTypedFor, showSuggestions, typedFor } from './app/speciesBox';
import { reloadIfStale } from './app/stale';
import { describeStarts, readStarts, restart, STARTS_KEY, startsOf, writeStarts } from './app/starts';
import {
  blankTarget, clampDays, clampLen, extraTerms, inLeague, keepsStars, leftOut, linksIn, MAX_RULES, setOptional, setShadows, spreadName, type League, type Shadows,
  type State,
} from './app/state';
import { canary } from './app/strategy';
import { extraCopies, inputKey, jobKey, setAskAtCopy, setRefusedFor, setTagAsk, shown, shownNames, shownPieces, upToDate } from './app/strings';
import { stayPut, stayWith } from './app/stay';
import { applyTheme, setTheme, THEME, themeNow } from './app/theme';
import { applyUndo, clearUndo, dropStaleText, startUndoTimer, tell, tellSaved, undoKey, undoState, undoTimer, withUndo } from './app/undo';
import { answer, answerOf, changedSince, WORD_INFO, wordProblem, WORDS_KEY, type Answer } from './app/wordCheck';
import { askNow, forgetTyped, isFix, langStanding, leftText, takeWord, wordIn } from './app/wordsNeeded';
import { displayName, type SpeciesRow } from './data';

/* ---------- drawing the page ---------- */

connect({ renderSetups, renderSetupBar, renderOpts, draw, refresh, later: () => later(), clearUndo, tellSaved, noPart });
/** What a setup for all species needs couldn't be loaded. */
function noPart() {
  if (reloadIfStale('page')) return;
  if (!state.all) return tell("Couldn't load “All species”. Check your connection, then try again.");
  noStrings(`<p class="warn">Couldn't load the part of IV Sieve for all species. Check your connection, then try again. Your settings are kept.</p>
    <button type="button" class="ghost" id="try-again">Try again</button>`, "Couldn't load the page.");
}
/** What the fields on screen were drawn for (see drafts). */
let drawnDrafts = drafts;

/** Everything about setups, and what the options and the strings say of them (one may take another's keepers). */
function renderSetups() { renderSetupBar(); renderOpts(); if (shown && upToDate()) show(shown); }

/** Set once the player picks a language on this page (a reload then takes them back to the picker). */
let pickedLang = false;
addEventListener('online', () => { if (namesWait) { setNamesWait(false); setLangNote(''); namesLang = 'english'; refresh(true); } });

// A link opened in this same tab changes only the part after "#", which doesn't reload the page by itself.
window.addEventListener('hashchange', () => { if (LINK.test(location.hash)) { flushRename(); location.reload(); } });
// The skip link would replace the settings in the address with "#result": move to the strings without it.
document.querySelector('a.skip')?.addEventListener('click', (e) => { e.preventDefault(); jumpToStrings(); });
// Nor may a link to the question about tag names, which opens it.
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('a[href="#tags-to-avoid"]')) return;
  e.preventDefault();
  const q = $<HTMLDetailsElement>('#tags-to-avoid');
  q.open = true; q.scrollIntoView({ block: 'start' }); q.querySelector('summary')!.focus({ preventScroll: true });
});

/**
 * Run work after the browser has painted the response to the user's input (keeps INP low):
 * a frame callback, then a task, so the click or keystroke shows before any heavy work starts.
 * Several requests before then are merged into one run.
 */
const queued = new Set<() => void>();
export function afterPaint(fn: () => void) {
  if (queued.size === 0) {
    const flush = () => { const fns = [...queued]; queued.clear(); fns.forEach((f) => f()); };
    if (typeof requestAnimationFrame === 'function' && document.visibilityState !== 'hidden') requestAnimationFrame(() => setTimeout(flush, 0));
    else setTimeout(flush, 0);
  }
  queued.add(fn);
}
const saveAndCompute = () => { save(); draw(); compute(); };

let namesLang = 'english';
/** With the game language's names in: a setup name the page gave takes them too, and everything is drawn again. */
function namesLoaded() {
  const s = typedFor && findSpecies(typedFor.typed), i = typedFor ? state.targets.indexOf(typedFor.t) : -1;
  if (typedFor && i >= 0) {
    const el = document.getElementById(`sp-${i}`) as HTMLInputElement | null;
    if (s && el) pickSpecies(el, s, true); else if (el) setNote(typedFor.t, `Nothing matches "${esc(typedFor.typed)}" in that language either. Check the spelling.`);
  }
  setTypedFor(null); setNamesWait(false);
  relabelSetups(englishName, speciesName);
  refresh(true);
  bulk?.follow();
}
/**
 * Draws everything that shows the settings. Always all of it: what a change affects is never worked out case by case, so
 * no part of the page can be left showing the settings from before. paint() changes only what differs.
 */
function draw() {
  const fresh = drawnDrafts !== drafts;
  drawnDrafts = drafts;
  if (fresh) { setDaysBad(false); setMaxBad(false); setExtraBad(false); badWords.clear(); }
  followChoice();
  dropStaleText();
  setRestoringFocus(true);
  stayPut(() => { renderSetupBar(); renderSession(fresh); renderTargets(fresh); renderOpts(fresh); renderTagNames(); });
  setRestoringFocus(false);
}
/** After any change to the settings: draws the page (at once if the caller needs the result, otherwise right after the tap or
 * keystroke has been shown), saves, and builds the strings again. */
function refresh(now = false) {
  markStale();
  // Species names follow the game language: load its names (a small file), then draw again with them.
  if (langNow() !== namesLang) { const lang = namesLang = langNow(); void import('./app/localNames').then((m) => m.loadNames(lang)).then(() => { if (namesLang === lang) namesLoaded(); }, () => {
    if (namesLang !== lang || reloadIfStale(pickedLang ? 'lang' : 'page')) return;
    // Offline: English names for now, and another try once back online.
    setNamesWait(true);
    if (typedFor) setNote(typedFor.t, namesMissing(typedFor.typed, lang), true);
    setLangNote(`Species names will switch to ${langName(lang)} next time you're online.`);
    refresh(true);
  }); }
  if (now) draw();
  afterPaint(saveAndCompute);
}

/* ---------- events ---------- */

let timer: ReturnType<typeof setTimeout> | undefined;
/** After a keystroke. A field just emptied, or not readable yet, is likely about to be typed in again: the page waits longer before it says so. */
const later = () => {
  const el = document.activeElement, unfinished = el instanceof HTMLInputElement && el.dataset.k !== 'speciesName' && (!el.value.trim() || el.getAttribute('aria-invalid') === 'true');
  markStale(); clearTimeout(timer); timer = setTimeout(typed, unfinished ? UNFINISHED_MS : 250);
};
const typed = () => { clearTimeout(timer); timer = undefined; refresh(); };
document.addEventListener('focusout', () => { if (timer) typed(); });

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'link-in') return;
  if (el.id === 'theme') return setTheme(el.value);
  if (el.id === 'setup-pick') { const to = el.value; saveNow(); return openSetup(to); }
  if (el instanceof HTMLInputElement && el.name === 'kind') return switchKind(el.value === 'all');
  if (el.id === 'setup-name') { clearTimeout(renameTimer); setRenameTimer(window.setTimeout(flushRename, 400)); return; }
  // Once whatever this input changes is in the settings: letters that change nothing yet leave Undo there.
  if (undoState) queueMicrotask(() => { if (undoKey !== JSON.stringify(state)) clearUndo(); });
  // A Japanese or Chinese keyboard may type full-width digits and signs: read them as the plain ones they look like.
  if (el instanceof HTMLInputElement && (el.inputMode === 'numeric' || el.inputMode === 'decimal' || el.id === 'o-extra')) {
    if ((e as InputEvent).isComposing) return; // mid-word: compositionend brings it back here
    const v = halfWidth(el.value), at = el.selectionStart;
    if (v !== el.value) { el.value = v; if (v.length >= (at ?? 0)) el.setSelectionRange(at, at); }
  }
  if (el.dataset.k === 'speciesName') setTypedFor(null); // typed anew since
  if (el.dataset.iv) { const i = +el.dataset.iv.split('-')[0]; return afterPaint(ivChecks[i] ??= () => ivCheck(i)); }
  if (state.all && forAll?.onInput(el, (e as InputEvent).isComposing)) return;
  const k = el.dataset.k;
  if (k && el.dataset.t !== undefined) {
    const t = state.targets[+el.dataset.t];
    if (el.dataset.r === undefined) {
      if (k === 'speciesName') {
        if (midWord(el, (e as InputEvent).isComposing)) return;
        showSuggestions(el);
        const s = findSpecies(el.value);
        if (!s) return;
        pickSpecies(el, s, false);
      } else if (k === 'family') t.family = el.checked;
      return refresh();
    }
    const r = t.rules[+el.dataset.r] as unknown as Record<string, unknown>;
    if (el.type === 'checkbox') r[k] = el.checked;
    else if (k === 'maxLevel') r[k] = +el.value;
    else r[k] = el.value;
    if (el instanceof HTMLSelectElement || el.type === 'checkbox') return refresh();
    return later();
  }
  if (el.dataset.guard) {
    const g = el.dataset.guard;
    if (g === '!shadow') setShadows(state, el.checked ? 'none' : 'both');
    else state.guardsOff = el.checked ? state.guardsOff.filter((x) => x !== g) : [...state.guardsOff, g];
    return refresh();
  }
  if (el.id === 'o-extra') {
    takeExtra(el);
    return later();
  }
  if (el.id === 'o-len') {
    setLenCustom(el.value === 'custom'); setMaxBad(false);
    if (!lenCustom) { state.maxLen = +el.value; writeDeviceLen(state.maxLen); }
    return refresh(true);
  }
  if (el.id === 'o-max') { setMaxBad(markField(el, boundProblem(el.value, BOUNDS.maxLen), true)); if (!maxBad) { state.maxLen = clampLen(+el.value); writeDeviceLen(state.maxLen); } return later(); }
  if (el.id === 'o-lang') { const lang = usableLang(el.value); leavingLang(); setLangNote(''); pickedLang = true; setNamesWait(false); setWords(lang, confirmedWords(lang)); return refresh(true); }
  if (el.dataset.ccount) { panel?.setCount(el.dataset.ccount, el.value); return; }
  if (el.dataset.wans) {
    const w = el.dataset.wans, lang = langNow(), v = el.value as Answer;
    if (v !== 'wrong') forgetTyped(w);
    writeWords(answer(readWords(), lang, w, v, state.words));
    refreshWords();
    return refresh();
  }
  if (el.dataset.word) {
    const w = el.dataset.word, v = el.value.trim().toLowerCase();
    const problem = wordProblem(v, w, langNow(), state.words);
    if (markField(el, problem, true)) { badWords.set(w, problem!); return later(); }
    badWords.delete(w);
    takeWord(w, v);
    refreshWords();
    return later();
  }
  if (el.id === 'o-shadows') { setShadows(state, el.value as Shadows); return refresh(true); } // the protection under What to keep, and what cards say of it, follow
  if (el.dataset.stars) { setStars(el.checked); el.checked = keepsStars(state.extraGuards); return; }
  if (el.dataset.guardOn) {
    const g = el.dataset.guardOn;
    setOptional(state, g, el.checked);
    return refresh(true); // it is both under What to keep and beside the strings
  }
  if (el.id === 'o-prefer') { state.prefer = el.value === 'left' ? 'left' : 'pastes'; return refresh(); }
  if (el.id === 'o-days') {
    setDaysBad(markField(el, daysProblem(el.value), true));
    if (daysBad) return later();
    setDays(clampDays(+el.value));
    return later();
  }
  const map: Record<string, keyof State> = { 'o-fresh': 'fresh', 'o-hundo': 'keepHundo', 'o-func': 'keepFunctional', 'o-nundo': 'keepNundo' };
  if (el.id === 'o-fresh') { setAskFresh(false); noteSaid(); setFreshBefore(null); sayFresh(slot(), el.checked); }
  if (map[el.id]) { (state as unknown as Record<string, unknown>)[map[el.id]] = el.checked; refresh(); }
});

// A report from the footer starts with what it takes to see the same page: the settings as they are when it is tapped.
document.getElementById('report')?.addEventListener('click', (e) => { (e.currentTarget as HTMLAnchorElement).href = feedbackUrl(); });

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b) return;
  if (b.id === 'add' || b.id === 'add-top') {
    if (!room()) return;
    state.targets.forEach((t) => cardOpen.set(t, false)); // the new card is the one to fill in
    const at = b.id === 'add' ? state.targets.length : 0;
    state.targets.splice(at, 0, blankTarget());
    stayWith(b.id === 'add' ? document.getElementById('ruled')?.previousElementSibling ?? $('#targets').lastElementChild : null); // the new card comes after it
    refresh(true);
    return document.getElementById(`sp-${at}`)?.focus(); // its species is what comes next, as in a blank setup
  }
  if (b.id === 'start-fresh') {
    // Only ever protects as much or more than before: a protection turned off for the last batch doesn't carry over unseen.
    const next = { ...restart(state), targets: [blankTarget()], fresh: false }, off = unprotected(next).map(lowerFirst);
    withUndo(off.length ? `Species cleared. Still not kept, as you chose for new setups: ${listNames(off)}.` : 'Species cleared, and every default protection is on.', () => { setState(next); setAskFresh(false); });
    return;
  }
  if (b.id === 'try-again') { flushRename(); return location.reload(); }
  if (b.id === 'dismiss-example') { setFirstVisit(false); return renderTargets(); }
  if (b.id === 'link-open') return openPastedLink();
  if (b.id === 'share' || b.id === 'share-full') {
    return copyText(shareLink(), b, 'Link copied', () => tell('Link copied. If you change this setup later, share a new link.', '', true), '', true);
  }
  if (b.id === 'starts-save' || b.id === 'starts-clear') {
    const kept = writeStarts(b.id === 'starts-save' ? startsOf(state) : null), own = readStarts();
    renderSetups();
    tell(`New setups on this device now start with ${own ? `these choices (${describeStarts(own)})` : "the site's defaults"}${kept ? '' : ', for this visit'}. The ones you have stay as they are.`);
    // To the line that says so, not its button: pressing the key again must not take it back.
    (document.getElementById('starts') ?? $('.guards-box > summary')).focus({ preventScroll: true });
    return;
  }
  if (b.id === 'undo-rename') {
    clearUndo();
    if (keptName) { setKeptName(''); renderSetupBar(); } // the note at the top would go on giving the old name
    const m = document.getElementById('setup-manage') as HTMLDetailsElement | null;
    if (m) m.open = true;
    const box = document.getElementById('setup-name') as HTMLInputElement | null;
    box?.scrollIntoView({ block: 'center' }); box?.focus({ preventScroll: true }); box?.select();
    return;
  }
  if (b.id === 'undo' && undoState) return applyUndo();
  if (b.id === 'bulk-copy') { flushRename(); saveNow(); return withBulk((m) => m.openCopy()); }
  if (b.id === 'setup-save' || b.id === 'setup-dup') return newSetup(true);
  if (b.id === 'setup-new') return newSetup(false);
  if (b.id === 'setup-delete') return deleteOpenSetup();
  if (b.id === 'setup-clear') return clearOpenSetup();
  if (b.id === 'shared-keep') { saveNow(); return withBulk((m) => { if (sharedPending) m.openShown(state, linkNote?.from.lang ?? state.lang); }); } // an edit from a moment ago has saved them by now
  if (b.id === 'shared-back') { restoreOwnLang(); setSharedPending(false); setView({}); if (store) openSetup(setupById(store, openId) ? openId : store.current); return; }
  if (b.id === 'shared-close') { setKeptName(''); setLinkNote(null); renderSetupBar(); return; }
  if (b.id === 'link-close') { setLinkNote(null); setBrokenLink(false); renderSetupBar(); return; }
  if (b.id === 'deleted-keep') { const kept = persist(); renderSetups(); return announce(kept ? 'Saved again on this device.' : `Not saved: you have ${MAX_SETUPS} setups. Delete one first.`); }
  if (b.id === 'deleted-open') { if (store) openSetup(store.current); return; }
  if (b.id === 'link-replace-no') { setConfirmReplace(false); renderSetupBar(); (document.getElementById('link-lang') as HTMLElement | null)?.focus(); return; }
  if ((b.id === 'link-lang' || b.id === 'link-replace-yes') && linkNote?.lang) {
    const c = linkNote.lang;
    if (b.id === 'link-lang' && c.using === 'own' && fixesLost().length) { setConfirmReplace(true); renderSetupBar(); (document.getElementById('link-replace-no') as HTMLElement | null)?.focus(); return; }
    setConfirmReplace(false);
    c.using = c.using === 'own' ? 'link' : 'own';
    const pick = c.using === 'own' ? c.own : c.link;
    if (c.link.lang !== c.own.lang) {
      if (c.using === 'link') setFixesBefore({ ...(readDeviceLang()?.fixes?.[c.link.lang] ?? {}) });
      else if (fixesBefore) { const d = readDeviceLang(); if (d) writeDeviceLang({ lang: pick.lang, words: { ...pick.words }, chosen: true, fixes: { ...d.fixes, [c.link.lang]: fixesBefore } }); setFixesBefore(null); }
    }
    if (pick.lang !== state.lang) leavingLang();
    setWords(pick.lang, pick.words);
    if (sharedPending) setSavedKey(canonical(state)); // part of opening the link, not an edit: saved only on Keep or a real change
    renderSetupBar();
    (document.getElementById('link-lang') as HTMLElement | null)?.focus();
    announce(`Using ${langName(pick.lang)}.`);
    return refresh(true);
  }
  if (b.id === 'shared-rename') {
    setKeptName(''); renderSetupBar();
    const m = document.getElementById('setup-manage') as HTMLDetailsElement | null;
    if (m) m.open = true;
    (document.getElementById('setup-name') as HTMLInputElement | null)?.focus();
    return;
  }
  if (undoState && b.closest('#app') && !b.closest('#setup-bar')) clearUndo();
  if (b.id === 'bar-go') return jumpToStrings();
  if (state.all && forAll?.onClick(b)) return;
  if (b.dataset.past) return $(`#piece-${b.dataset.past} :is(.copy,#tag-names)`).focus(); // a screen reader would read thousands of characters on the way there
  if (b.dataset.del) {
    const sp = byId.get(state.targets[+b.dataset.del].species); const name = sp ? displayName(sp) : 'species';
    return withUndo(`Removed ${name}.`, () => { state.targets.splice(+b.dataset.del!, 1); });
  }
  if (b.dataset.addrule) return toggleLeague(+b.dataset.addrule, b.dataset.league as League);
  if (b.dataset.duprule) { const [ti, ri] = b.dataset.duprule.split('-').map(Number); const rs = state.targets[ti].rules; if (rs.length >= MAX_RULES) return; rs.splice(ri + 1, 0, { ...rs[ri] }); return refresh(true); }
  if (b.dataset.delrule) {
    const [ti, ri] = b.dataset.delrule.split('-').map(Number);
    const name = spreadName(state.targets[ti].rules, ri);
    return withUndo(`Removed ${inLeague(name)}.`, () => dropRules(state.targets[ti], (_, i) => i === ri));
  }
  // A page left open: "never powered up" may have been said about an earlier batch by now.
  if ((b.dataset.copy || b.dataset.tagsOk) && freshRunsOut()) { setAskAtCopy(true); refresh(true); return; }
  if ((b.dataset.copy || b.dataset.xcopy || b.dataset.tagsOk) && !upToDate()) {
    // Settings changed since these strings were made: copy nothing, and make sure new ones are on their way.
    markStale(); refresh();
    return announce('Strings are updating. Copy again in a second.');
  }
  if (b.dataset.copy && tagsToAsk(shownPieces).length) {
    setTagAsk(+b.dataset.copy); show(shown!);
    const ask = $('#tag-names');
    ask.scrollIntoView({ block: 'nearest' }); focusQuietly(ask);
    return announce($('#tag-names-q').textContent!); // focus alone isn't always read: the button that had it is gone (Orca said nothing)
  }
  const paste = b.dataset.copy ?? b.dataset.tagsOk; // or the tag question answered, and copied with the same tap
  if (paste) {
    const i = +paste, text = shownPieces[i] ?? '', all = shownPieces, asked = b.dataset.tagsOk ? [...tagRisks(all).keys()] : null;
    return copyText(text, b, all.length > 1 ? `Copied paste ${i + 1} ✓` : 'Copied ✓', () => {
      if (asked) { tagNames.add(asked); setTagAsk(null); }
      setRefusedFor(''); noteCopy(slot(), text, all, keptNow());
      if (!asked) { if (shown) show(shown); return; }
      const find = () => $<HTMLButtonElement>(`[data-copy="${i}"]`);
      stayPut(() => { if (shown) show(shown); }, find); // the question can be taller than the screen: without it, Copied ✓ would be out of sight
      focusQuietly(find());
      return find();
    }, `Copied paste ${i + 1}, for ${shownNames[i]}`);
  }
  if (b.id === 'copy-every-tag') return copyText(fullTagSearch, b, 'Copied ✓', undefined, undefined, true);
  if (b.dataset.xcopy) return copyText(extraCopies[+b.dataset.xcopy] ?? '', b, 'Copied ✓');
  if (b.dataset.canary) return copyText(canary(state.maxLen, ...canaryTerms()), b, 'Test copied ✓', undefined, undefined, true);
  if (b.dataset.ccopy) {
    const [w, i] = b.dataset.ccopy.split('|');
    return copyText(panel?.samplesOf(langNow(), w)[+i] ?? w, b, 'Copied ✓');
  }
  if (b.dataset.wcopy) {
    const [w, i] = b.dataset.wcopy.split('|');
    return copyText(panel?.sampleIn(langNow(), panel.samplesOf(langNow(), w)[+i] ?? w) ?? '', b, 'Copied ✓');
  }
  if (b.id === 'words-reset') { setWords(state.lang, {}); refresh(true); if (document.getElementById('word-panel')?.hasAttribute('open')) openWordPanel(false); return; }
  if (b.hasAttribute('data-keep-checked')) {
    const lang = langNow();
    const changes = changedSince(readWords(), lang, state.words, askNow());
    let store = readWords();
    setWords(lang, { ...state.words, ...Object.fromEntries(changes.map((c) => [c.w, c.was])) });
    for (const c of changes) { const { [c.w]: _drop, ...rest } = store[lang] ?? {}; store = { ...store, [lang]: rest }; }
    writeWords(store);
    announce(`Using your old ${changes.length === 1 ? 'word' : 'words'}. Check ${changes.length === 1 ? 'it' : 'them'} again in your game under This device.`);
    return refresh(true);
  }
  if (b.dataset.evoTo) {
    const [i, id] = b.dataset.evoTo.split('|'), to = byId.get(id), t = state.targets[+i];
    if (!to || !t) return;
    setSpecies(t, to.id);
    notes.delete(t);
    refresh(true);
    focusQuietly(document.getElementById(`card-h-${i}`)); // the species box would select its text and list suggestions
    return announce(`Now sorting for ${displayName(to)}.`);
  }
  if (b.dataset.only) {
    const t = state.targets[+b.dataset.only];
    if (!t) return;
    notes.delete(t);
    return withUndo(`Now sorting only ${displayName(byId.get(t.species)!)}.`, () => { state.targets = [t]; });
  }
  if (b.dataset.useLang) { const lang = usableLang(b.dataset.useLang); leavingLang(); setLangNote(''); pickedLang = true; setNamesWait(false); setWords(lang, confirmedWords(lang));
    const el = b.closest('.card')?.querySelector<HTMLInputElement>('[data-k=speciesName]');
    setTypedFor(null);
    if (el) lookUpTyped(+el.dataset.t!, el.value);
    refresh(true);
    return announce(`Game language: ${langName(lang)}.`);
  }
  if (b.dataset.evoAll) {
    // One card per evolution, each with these spreads and covering this species (it keeps its IVs when it evolves).
    const i = +b.dataset.evoAll, t = state.targets[i], s = t && byId.get(t.species);
    if (!s) return;
    const add = evoChoices(s);
    if (!add.length || add.length - 1 > room()) return; // the button is off then: only all of them covers it
    sortedAsEvolutions.add(s.id);
    pinCards();
    const fits = add.map((x) => spreadsFor(x, t.rules));
    const cards = add.map((x, k) => ({ species: x.id, family: true, rules: fits[k].rules }));
    cards.forEach((c, k) => { madeTogether.add(c); cardOpen.set(c, k === 0 && isOpen(t)); }); // the first takes this card's place; the rest start closed
    state.targets.splice(i, 1, ...cards);
    refresh(true);
    focusQuietly(document.getElementById(`card-h-${i}`));
    return announce(`Now sorting for ${listNames(add.map(displayName))}, each with the same leagues. Each also covers ${displayName(s)}.${fits.map((f) => f.off).join('')}`);
  }
  if (b.id === 'protect-too') {
    const add = borrowNow(); // worked out again: another tab may have changed that setup
    if (!add) return refresh(true);
    pinCards();
    return withUndo(() => borrowedText(add.from), () => lend(state, add));
  }
  if (b.dataset.evoAdd) {
    const [i, ids] = b.dataset.evoAdd.split('|'), t = state.targets[+i];
    const add = ids.split(',').map((id) => byId.get(id)).filter((x): x is SpeciesRow => !!x);
    if (!t || !add.length || add.length > room()) return;
    add.forEach((x) => sortedAsEvolutions.delete(x.id));
    pinCards();
    const fits = add.map((x) => spreadsFor(x, t.rules));
    const cards = add.map((x, k) => ({ species: x.id, family: true, rules: fits[k].rules }));
    cards.forEach((c) => cardOpen.set(c, false)); // added below, closed: the note stays in view for adding more
    state.targets.splice(+i + 1, 0, ...cards);
    refresh(true);
    // Stay in the note, for adding the next one: the player picked this species, so its box needs no attention.
    focusQuietly(document.querySelector<HTMLElement>(`[data-fam="${i}"] [data-evo-add^="${i}|"]:not([disabled])`) ?? document.getElementById(`card-h-${i}`));
    return announce(`Added ${listNames(add.map(displayName))} below, with the same leagues, closed.${fits.map((f) => f.off).join('')}`);
  }
  if (b.dataset.goto) { const k = +b.dataset.goto; showCard(k, true); document.querySelector(`.card[data-i="${k}"]`)?.scrollIntoView({ block: 'start' }); focusQuietly(document.getElementById(`card-h-${k}`) ?? document.getElementById(`sp-${k}`)); return; }
  if (b.dataset.toggle) { const i = +b.dataset.toggle; return showCard(i, !isOpen(state.targets[i])); }
  if (b.dataset.evoPick) { showCard(+b.dataset.evoPick, true); const el = document.getElementById(`sp-${b.dataset.evoPick}`) as HTMLInputElement | null; el?.focus(); el?.select(); return; }
  if (b.dataset.evoOk) {
    const t = state.targets[+b.dataset.evoOk], s = t && byId.get(t.species);
    if (!s) return;
    underCap.add(askLeagues(s, t.rules).map((l) => `${s.id}|${l}`));
    compute();
    const out = $('#result'); // the strings come into this section
    focusQuietly(out);
    if (out.getBoundingClientRect().top < 0) out.scrollIntoView({ block: 'start' });
    return;
  }
  if (b.dataset.shadows) { setShadows(state, b.dataset.shadows as Shadows); refresh(true); return announce({ none: 'Shadow Pokémon are left out.', both: 'Shadow Pokémon are sorted along with the others.', only: 'Only Shadow Pokémon are sorted.' }[b.dataset.shadows as Shadows]); }
  if (b.id === 'changes-seen') { knowGuards(); acceptChange(slot(), keptNow()); if (shown) show(shown); $('#result').focus({ preventScroll: true }); return; }
  if (b.id === 'fresh-yes') { state.fresh = true; setAskFresh(false); noteSaid(); sayFresh(slot(), true); return refresh(true); }
  if (b.dataset.days) {
    setDays(+b.dataset.days); setDaysBad(false);
    refresh(true);
    return announce(state.catchDays ? `Only Pokémon caught in the last ${daysText()} now.` : 'Pokémon of any age now.');
  }
  if (b.dataset.onlyOut) {
    const out = leftOut(b.dataset.onlyOut);
    if (out) setExtra(extraTerms(state.extraGuards).map((t) => (t === b.dataset.onlyOut ? out : t)));
    return;
  }
  if (b.dataset.onlyOk) { onlyThese.add([b.dataset.onlyOk]); return refresh(true); }
  if (b.id === 'go-keep') {
    const box = document.querySelector<HTMLDetailsElement>('.guards-box')!;
    box.open = true; $('#keep').scrollIntoView({ block: 'start' }); box.querySelector('summary')!.focus({ preventScroll: true });
    return;
  }
  if (b.id === 'go-lang' || b.id === 'words-open') return openWordPanel();
  if (b.id === 'go-manage') {
    const m = document.getElementById('setup-manage') as HTMLDetailsElement | null;
    if (m) { m.open = true; m.scrollIntoView({ block: 'start' }); (document.getElementById('setup-name') as HTMLElement | null)?.focus({ preventScroll: true }); }
    return;
  }
  if (b.dataset.cmarkOk) {
    // Same count in both languages, and the player says so: the same answer as ticking "Finds what it says".
    const w = b.dataset.cmarkOk;
    forgetTyped(w);
    writeWords(answer(readWords(), langNow(), w, 'ok', state.words));
    refreshWords();
    return refresh();
  }
  if (b.dataset.langPick) {
    const sel = document.getElementById('o-lang') as HTMLSelectElement | null;
    if (sel) { sel.value = b.dataset.langPick; sel.dispatchEvent(new Event('input', { bubbles: true })); (document.getElementById('o-lang') as HTMLElement | null)?.focus({ preventScroll: true }); }
    return;
  }
  if (b.id === 'go-lang-box') {
    const box = document.querySelector('.lang-box') as HTMLDetailsElement | null;
    if (box) { box.open = true; box.scrollIntoView({ block: 'start' }); (document.getElementById('o-lang') as HTMLElement | null)?.focus({ preventScroll: true }); }
    return;
  }
  if (b.dataset.trust) {
    setTrusted(langNow(), b.dataset.trust === 'on');
    if (document.getElementById('word-panel')?.hasAttribute('open')) openWordPanel(false);
    announce(b.dataset.trust === 'on' ? 'Using the default words without checking.' : 'Checking the words on this device.');
    return refresh(true);
  }
  if (b.hasAttribute('data-wall-no')) { const g = wallAsk; setWallAsk(null); openWordPanel(false); (document.querySelector(`[data-wall="${g}"]`) as HTMLElement | null)?.focus(); return; }
  if (b.dataset.wall && (!VERIFIED[langNow()] || langStanding().open.some((w) => (WORD_INFO[w]?.group ?? 'Other') === b.dataset.wall))) { setWallAsk(b.dataset.wall); openWordPanel(false); (document.querySelector('[data-wall-yes]') as HTMLElement | null)?.focus(); return; }
  if (b.dataset.wall || b.dataset.wallYes) {
    setWallAsk(null);
    const lang = langNow(), g = (b.dataset.wall || b.dataset.wallYes)!;
    let store = readWords();
    for (const w of askNow()) if ((WORD_INFO[w]?.group ?? 'Other') === g && !answerOf(store, lang, w, wordIn(lang, w)) && !isFix(lang, w)) store = answer(store, lang, w, 'ok', state.words);
    writeWords(store);
    openWordPanel(false);
    announce(`Marked as working. ${leftText()}.`);
    return refresh();
  }
  if (b.id === 'words-done' || b.id === 'words-done-2') return closeWordPanel();
});

listenToSpeciesBoxes();
document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).id === 'link-in' && e.key === 'Enter') { e.preventDefault(); openPastedLink(); }
});
// A keyboard finishes a word: read it now, if input while composing was skipped.
document.addEventListener('compositionend', (e) => { const el = e.target as HTMLElement; if (el instanceof HTMLInputElement && !(el.dataset.k === 'speciesName' && isRead(el))) el.dispatchEvent(new Event('input', { bubbles: true })); });

document.addEventListener('toggle', (e) => {
  const d = e.target as HTMLDetailsElement;
  const list = d.querySelector('[data-klist]') as HTMLElement | null;
  if (d.open && list) keeperTable(+list.dataset.klist!, list);
  if (d.dataset?.more) {
    const [ti, ri] = d.dataset.more.split('-').map(Number), r = state.targets[ti]?.rules[ri];
    if (r) { if (d.open) moreOpen.add(r); else moreOpen.delete(r); }
  }
}, true);

applyTheme(themeNow());
if (state.all) {
  renderSetupBar(); // the switch works meanwhile
  $('#kind-hint').textContent = 'Loading…';
  loadAll().then(() => refresh(true), () => { renderSetupBar(); noPart(); });
} else refresh(true);
// Checking words means leaving for the game, and a phone may reload the page meanwhile: reopen the check where it was.
let reopen = false;
try { reopen = sessionStorage.getItem('ivsieve-wordcheck-open') === langNow(); } catch { /* ignore */ }
if (reopen && !adding) openWordPanel(); // one panel at a time
// Where the word check is likely needed, fetch its code once the page has settled, so it opens at once (and offline).
else if (langNow() !== 'english' || !langStanding().ready) setTimeout(() => withPanel(() => {}), 3000);
returnAfterReload();
if (adding) withBulk((m) => m.openAdd(linksIn(address)));

/**
 * Keeps this tab in step with what other tabs saved (or what they saved while this page sat in the background or in the
 * back/forward cache): the setups, then what belongs to the device. A change made here and not saved yet always stays.
 */
function followOthers() {
  let news = false;
  applyTheme(themeNow());
  const latest = readStore();
  if (latest) {
    const before = store, own = setupById(latest, openId);
    setStore(latest);
    // Deleted in another tab: keep it on screen and say so, rather than switch setups without a word.
    if (!own && !sharedPending && openId && !deletedName) setDeletedName((before && setupById(before, openId)?.name) || 'This setup');
    if (own && !sharedPending) {
      setDeletedName(''); // or brought back there with Undo
      const step = reconcile(own, { key: seenKey, rev: seenRev, unsaved: canonical(state) !== savedKey });
      if (step === 'rewrite') persist();
      if (step === 'follow') {
        if (undoState?.kind === 'state') clearUndo(); // its settings were replaced; a deleted setup can still come back
        setState(opened(own)); noteSaid(); setSavedKey(canonical(state));
        news = true;
      }
      if (step !== 'keep') see();
      if (freshRunsOut()) news = true;
    }
  }
  const d = readDeviceLang();
  if (d && langKey(d) !== langSeen && langKey(state) === langSeen) { setWords(d.lang, d.words); setLangSeen(langKey(d)); news = true; }
  // The paste limit too: a stale higher one could be cut off by the game.
  if (deviceLen() !== state.maxLen) { state.maxLen = deviceLen(); setLenCustom(false); news = true; }
  // The word check's answers are read from the device each time they're used: strings built on other answers are out of date.
  if (news) setDrafts({});
  // Also while there are none (they wait for a word that was checked in the other tab): what counts is what was last worked out.
  panel?.follow();
  bulk?.follow();
  if (news || jobKey !== inputKey()) refresh(true); else renderSetups();
}
/** What tabs share: a change to any of these in another tab is followed here. */
const FOLLOWED = new Set<string>([KEYS.setups, LANG_KEY, LEN_KEY, WORDS_KEY, CHECK_HERE_KEY, THEME, CAP_KEY, ONLY_KEY, STARTS_KEY]);
window.addEventListener('storage', (e) => { if (e.key === null || FOLLOWED.has(e.key)) followOthers(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) { followOthers(); save(); } }); // its address too: see saveLeaving
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') followOthers(); else saveNow(); }); // a phone may drop a hidden page without another word
window.addEventListener('pagehide', () => { flushRename(); saveLeaving(); });
document.addEventListener('focusout', (e) => { if ((e.target as HTMLElement).id === 'setup-name') flushRename(true); });

if (document.readyState === 'complete') startAnalytics(); else addEventListener('load', () => startAnalytics(), { once: true });

if ('serviceWorker' in navigator && window.top === window && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
}

// The Undo note closes itself after a while, with ✕ or Escape; the timer waits while a mouse is over it.
{
  const toast = document.getElementById('toast')!;
  document.getElementById('undo-close')!.addEventListener('click', clearUndo);
  toast.addEventListener('keydown', (e) => { if (e.key === 'Escape') clearUndo(); });
  toast.addEventListener('mouseenter', () => clearTimeout(undoTimer));
  toast.addEventListener('mouseleave', () => { if (!toast.hidden) startUndoTimer(); });
}

// Hide the bottom bar while the strings themselves are on screen, and point its button at them.
if ('IntersectionObserver' in window) {
  // The observer only fires when the strings come into or leave view, so a fast fling or jump past them
  // would leave a stale arrow: the arrow also follows scrolling.
  const go = $('#bar-go');
  let queued = false;
  const arrow = () => {
    queued = false;
    const label = $('#result').getBoundingClientRect().bottom <= 0 ? 'Jump to strings ↑' : 'Jump to strings ↓';
    if (go.textContent !== label) go.textContent = label;
    barAway();
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(arrow); } };
  new IntersectionObserver(([e]) => {
    arrow();
    barAway(e.isIntersecting);
  }).observe($('#result'));
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  $('#result').addEventListener('scroll', queue, { passive: true });
  new MutationObserver(queue).observe($('#result'), { childList: true, subtree: true });
}
