import './style.css';
import { startAnalytics } from './app/analytics';
import { evoChoices, onlyAsks, onlyHtml, room, sortedAsEvolutions, underCapAsks, underCapHtml } from './app/cardNotes';
import { cardOpen, isOpen, moreOpen, pinCards } from './app/cardState';
import { cardSummary, listNames, orList, prose, spreadsFor } from './app/cardText';
import { notes, renderTargets, setNote, SHADOW_CHOICES, showCard, toggleLeague } from './app/cardView';
import { dropRules, setSpecies } from './app/cards';
import { acceptChange, changedSinceCopy, copiedLately, keptBy, knowGuards, newGuards, noteCopy } from './app/copies';
import {
  canTrust, CAP_KEY, CHECK_HERE_KEY, checkHere, confirmedWords, isTrusted, LANG_KEY, LEN_KEY, ONLY_KEY, onlyThese, readDeviceLang, readWords, setTrusted, underCap,
  writeDeviceLang, writeDeviceLen, writeWords,
} from './app/device';
import { $, announce, check, esc, focusQuietly, markField, opt } from './app/dom';
import { askLeagues, eventOnly, laterForms, otherBranches } from './app/evolve';
import { boundProblem, BOUNDS, daysProblem, extraProblem, halfWidth } from './app/fields';
import { badWords, langNote, langNow, leavingLang, meaningOf, myLang, namesWait, relabelSetups, setLangNote, setNamesWait, setWords } from './app/gameLang';
import {
  ADDED_SINCE, langName, LANGUAGES, phoneLang, TERMS_BUILT, translateOwn, translatePiece, translateWith, twinWord, usableLang, VERIFIED, WORD_LIST, wordsFor,
} from './app/i18n';
import { KEEPS, lowerFirst, unprotected } from './app/linkSafety';
import { n } from './app/num';
import type { OptimizeInput } from './app/optimize';
import { paint } from './app/paint';
import {
  byId, clashingSetups, findSpecies, hasMega, ivReport, keeperTotals, keptForOthers, plan, rangeHint, settingProblems, strongElsewhere, type Reason,
} from './app/plan';
import { Pool, solve } from './app/pool';
import { blindText, breakdownHtml, eachHtml, ending, levelRuns, upsellHtml } from './app/resultText';
import {
  adding, address, anew, askFresh, askWhy, connect, deletedName, deviceLen, drafts, englishName, firstVisit, freshRunsOut, keepShared, langKey, langSeen, LINK,
  linkNote, noteSaid, opened, openId, openSetup, persist, returning, save, savedKey, saveLeaving, saveNow, see, seenKey, seenRev, setAdding, setAskFresh,
  setBrokenLink, setDeletedName, setDrafts, setFirstVisit, setKeptName, setLangSeen, setLinkNote, setSavedKey, setSharedPending, setState, setStore, setView,
  sharedPending, shareLink, slot, speciesName, state, store,
} from './app/session';
import {
  addSent, deleteOpenSetup, fixesBefore, fixesLost, flushRename, followChoice, newSetup, renameTimer, renderSetupBar, restoreOwnLang, setConfirmReplace,
  setFixesBefore, setRenameTimer,
} from './app/setupBar';
import { get as getStored, KEYS, readStore, sayFresh, set as setStored } from './app/setupStore';
import { autoName, byId as setupById, canonical, followName, isUntouchedExample, MAX_SETUPS, reconcile } from './app/setups';
import { listenToSpeciesBoxes, lookUpTyped, madeTogether, namesMissing, pickSpecies, setRestoringFocus, setTypedFor, showSuggestions, typedFor } from './app/speciesBox';
import { describeStarts, readStarts, restart, sameStarts, STARTS_KEY, startsOf, writeStarts } from './app/starts';
import {
  ageTerm, ANDROID_SAFE, blankTarget, BUILT, clampDays, clampLen, encodeState, example, extraTerms, FRESH_LEVELS, GUARD_LABELS, guardsFor, inLeague, keepsStars,
  leftOut, LEN_PRESETS, linksIn, linkValue, looseOr, MAX_LEN, MAX_RULES, MIN_LEN, minCp, OPTIONAL_GUARDS, ownTerms, setOptional, setShadows, shadowsOf, SHORT,
  spreadName, tidied, TRADED, typedTerms, withStars, type League, type Rule, type Shadows, type State,
} from './app/state';
import { canary, type Outcome } from './app/strategy';
import { applyTheme, setTheme, THEME, themeNow, THEMES } from './app/theme';
import { applyUndo, clearUndo, dropStaleText, startUndoTimer, tell, undoKey, undoState, undoTimer, withUndo } from './app/undo';
import { answer, answerOf, changedSince, standing, usedWords, WORD_INFO, wordProblem, WORDS_KEY, wordsToAsk, type Answer } from './app/wordCheck';
import type { Job, JobResult } from './app/worker';
import { longLink } from './app/zip';
import { ALL_ROWS, costumeOf, dexInfo, displayName, genderOf, megasOf, pickedForms, rowForms, sizesOf, SPECIES, storageForm, type SpeciesRow } from './data';
import { ALL_LEVELS } from './engine/cpm';
import { selectedLevels } from './engine/levels';
import { coreOf } from './engine/piece';
import { byStatsAlone } from './engine/simulate';
import type { IV } from './engine/types';

/* ---------- settings and named setups ---------- */

connect({ renderSetups, renderSetupBar, renderOpts, draw, refresh, later: () => later(), clearUndo });
/** What the fields on screen were drawn for (see drafts). */
let drawnDrafts = drafts;
/** Copy was refused until it is answered: brought into view with the new strings. */
let askAtCopy = false;
/** Fields the page can't read right now (the strings wait for them). */
let daysBad = false;
let maxBad = false;
let extraBad = false;
/** "Never powered up" as ticked before the days were cleared, to put back when they're entered again in the same settings. */
let freshBefore: { st: State; on: boolean } | null = null;
/** The word group whose "Mark as working" is waiting for a yes (in a language not checked on a device). */
let wallAsk: string | null = null;

/** The one way extra search terms change, typed or by a button: what can't be kept is marked in its field, never cut. */
function takeExtra(el: HTMLInputElement, stars = keepsStars(state.extraGuards)) {
  const all = stars ? withStars(el.value, true) : el.value;
  extraBad = markField(el, extraProblem(all));
  if (!extraBad) state.extraGuards = all;
}
/** "Keep 3 stars and better", from any of its checkboxes. The field for other terms never shows the two it stands for. */
function setStars(on: boolean) {
  const all = withStars(state.extraGuards, on);
  state.extraGuards = all;
  const el = $<HTMLInputElement>('#o-extra');
  if (!extraBad) el.value = typedTerms(all);
  refresh(true);
}
function setExtra(terms: string[]) {
  const el = $<HTMLInputElement>('#o-extra'), all = terms.join('&');
  el.value = typedTerms(all);
  takeExtra(el, keepsStars(all)); // the field never shows those two, so what it says of them comes from here
  refresh(true);
  if (extraBad) { const more = el.closest('details'); if (more) more.open = true; el.focus(); }
}

/** Opens a pasted link the way tapping it would (the page reloads with it, so a link to a new setup gets the usual note). */
function openPastedLink() {
  const input = document.getElementById('link-in') as HTMLTextAreaElement | null;
  const err = document.getElementById('link-err');
  const text = input?.value ?? '', links = linksIn(text), several = links.length > 1 || links[0]?.kind === 'b';
  let value: string | null = links[0]?.value ?? linkValue(text);
  if (value && links[0]?.kind === 'z') try { value = longLink(value); } catch { value = null; }
  if (!several && (!value || !linkValue(value))) { if (err) err.hidden = false; announce("That isn't a link to an IV Sieve setup."); input?.focus(); return; }
  if (err) err.hidden = true;
  flushRename();
  if (several) { saveNow(); return withBulk((m) => m.openAdd(links)); }
  // Only the part after "#" changes, which on its own doesn't reload the page: reload it.
  history.replaceState(null, '', `${location.pathname}#s=${value}`);
  location.reload();
}

/** Everything about setups, and what Options and the strings say of them (one may take another's keepers). */
function renderSetups() { renderSetupBar(); renderOpts(); if (shown && upToDate()) show(shown); }

/** A search term as the strings write it: in the game language, with the player's word fixes. Any term shown in the page's
 * prose goes through this, so what the page says matches what is pasted. */
function shownTerm(t: string): string {
  try { return translateWith(t, wordsFor(langNow(), state.words)); } catch { return t; }
}
/** The player's own terms as the strings write them. */
const shownOwn = (t: string) => translateOwn(t, wordsFor(langNow(), state.words));
const daysText = () => (state.catchDays === 1 ? '24 hours' : `${esc(n(state.catchDays))} days`);
const daysHint = () => state.catchDays
  ? `Adds <code translate="no">${esc(shownTerm(ageTerm(state.catchDays)!))}</code>: caught in the last ${daysText()}.`
  : 'Leave blank to include Pokémon of any age. 1 means the last 24 hours.';

/** The one way the days change. Clearing them and entering them again puts back the player's tick from before. */
function setDays(days: number) {
  const had = state.catchDays > 0, ticked = state.fresh;
  state.catchDays = days;
  if (!days) state.fresh = false;
  if (had && !days) freshBefore = { st: state, on: ticked }; else if (!had && days) state.fresh = freshBefore?.st === state && freshBefore.on;
}
const freshAsk = () => (askWhy === 'fewer' ? 'You said none had been powered up before you let these strings select more Pokémon.' : 'Last time, you said none of your catches had been powered up.');
function renderSession(fresh = false) {
  paint($('#session'), `<h2 class="h-small" id="session-h">Which catches are you sorting?</h2>
  <div class="grid">
    <label>Caught within (days)<input id="o-days" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Any time" value="${esc(String(state.catchDays || ''))}"></label>
  </div>
  <p class="hint" id="o-days-hint">${daysHint()}</p>
  ${askFresh && state.catchDays ? `<p class="warn" id="ask-fresh">${freshAsk()} If that is true of all the ones you're sorting now, tick it again.</p>` : ''}
  ${check('id="o-fresh"', state.fresh, `None of them have been powered up (${state.catchDays ? 'sharper strings' : 'needs a day count above'})`, state.catchDays ? '' : ' disabled')}
  ${state.catchDays ? `<p class="hint">Don't tick this if any Pokémon from that period were powered up, by you or by a trade partner before trading.</p>
  <details class="why"><summary>Why it helps</summary><p class="hint">Catches arrive at whole levels 1 to 35, so if none were powered up, the strings can use CP and HP more aggressively. Mighty Pokémon from GO Wild Area events arrive at up to level 45, and the strings allow for that.</p></details>` : ''}
  <label class="apart">Shadow Pokémon<select id="o-shadows">${SHADOW_CHOICES.map(([v, l]) => opt(v, l, shadowsOf(state))).join('')}</select></label>`, fresh);
}

/** Custom… picked, before a number is typed: the limit stays as it was until then. */
let lenCustom = false;
function lenChoice(): string { return !lenCustom && (LEN_PRESETS as readonly number[]).includes(state.maxLen) ? String(state.maxLen) : 'custom'; }

const STARS_LABEL = '3 stars or better';
/** What the list of protections adds up to, naming what is off: "18 on" alone read as everything being covered. */
function guardCount(): string {
  const short = (l: string) => lowerFirst(l.replace(/ \(.*\)$/, ''));
  const off = [...GUARD_LABELS.filter(([g]) => state.guardsOff.includes(g)).map(([, l]) => short(l)),
    ...OPTIONAL_GUARDS.filter(([g]) => !state.guardsOn.includes(g)).map(([, l]) => short(l)), ...(keepsStars(state.extraGuards) ? [] : [STARS_LABEL])];
  const all = GUARD_LABELS.length + OPTIONAL_GUARDS.length + 1;
  return `${all - off.length} on${off.length ? `, ${off.length} off: ${off.length > 4 ? `${off.slice(0, 3).join(', ')} and ${off.length - 3} more` : listNames(off)}` : ''}`;
}
/** The two words the paste test is written with, in the game's language. */
const canaryTerms = (): [cp: string, hp: string] => { const w = wordsFor(langNow(), state.words); return [w.cp, w.hp]; };

/** Under What to keep: makes the choices there what new setups on this device start with, and takes that back. Nothing is said
 * while they are the site's defaults, nor over settings from a link the player hasn't kept: those are someone else's choices. */
function startsHtml(): string {
  const own = readStarts(), here = startsOf(state), same = sameStarts(here, own ?? example());
  if (sharedPending || (!own && same)) return '';
  const button = (id: string, label: string) => `<button type="button" class="link" id="${id}">${label}</button>`;
  // What would be saved is named first: one of these may have been switched off for one batch only.
  const save = same || sameStarts(here, example()) ? '' : `${button('starts-save', 'Use these choices for new setups')} (${esc(describeStarts(here))})`;
  const now = own ? `New setups on this device start with ${same ? 'these choices' : `other choices (${esc(describeStarts(own))})`}. ` : '';
  return `<p class="hint" id="starts" tabindex="-1">${now}${save}${own ? `${save ? ' · ' : ''}${button('starts-clear', "Use the site's defaults for new setups")}` : ''}</p>`;
}

function renderOpts(fresh = false) {
  const guardsOn = GUARD_LABELS.filter(([t]) => !state.guardsOff.includes(t)).length;
  const stars = keepsStars(state.extraGuards), typed = typedTerms(state.extraGuards);
  const canaryNow = canaryTerms();
  const choice = lenChoice();
  const len = esc(n(state.maxLen));
  paint($('#opts'), `<h2>What to keep</h2>
  <p class="hint">For every species here, beside the best for its leagues.</p>
  <div class="grid">
    ${check('id="o-hundo"', state.keepHundo, 'Hundos (15/15/15)')}
    ${check('id="o-func"', state.keepFunctional, 'Functional hundos')}
    ${check('id="o-nundo"', state.keepNundo, 'Nundos (0/0/0)')}
  </div>
  <p class="hint">A functional hundo is 15/15/14 (or lower HP) with exactly the same stats as a hundo at level 50 or 51, because HP rounds down.</p>
  <details class="guards-box"${guardsOn < GUARD_LABELS.length || typed ? ' open' : ''}><summary><span>Keep Pokémon that are… <span class="meta" id="g-count">${guardCount()}</span></span></summary>
    <div class="grid guards">${GUARD_LABELS.map(([term, label]) => check(`data-guard="${esc(term)}"`, !state.guardsOff.includes(term), esc(label))).join('')}${OPTIONAL_GUARDS.map(([term, label]) => check(`data-guard-on="${esc(term)}"`, state.guardsOn.includes(term), esc(label))).join('')}${check('data-stars="1"', stars, STARS_LABEL)}</div>
    ${state.guardsOn.includes(BUILT) ? '<p class="hint">Near a CP cap goes by CP alone, so it also keeps ones that just happened to be caught there.</p>' : ''}
    ${!state.guardsOff.includes('mega0') && hasMega(state) ? '<p class="hint">Turn off Mega Evolved only if you mean to sort ones you have already Mega Evolved. The game remembers it for good.</p>' : ''}
    ${!state.guardsOff.includes('!xxl') && state.targets.some((t) => byId.get(t.species)?.sizes?.includes('xxl')) ? '<p class="hint">XXL doesn\'t protect the Super Size ones you picked: all of them are XXL.</p>' : ''}
    <p class="hint" id="shadow-hint"${state.guardsOff.includes('!shadow') ? '' : ' hidden'}>With Shadow off, Shadow Pokémon are judged by the IVs they have now, not the +2 to each they would get from purifying.</p>
    <label>Other search terms to exclude, separated by &amp; (for example !hatched)<input id="o-extra" value="${esc(typed)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  </details>
  ${startsHtml()}
  ${state.targets.length > 1 ? `<div class="grid">
    <label>With several species, prefer<select id="o-prefer">${opt('pastes', 'Fewest pastes', state.prefer)}${opt('left', 'Fewest left to check', state.prefer)}</select></label>
  </div>
  <p class="hint">"Fewest left to check" can take more pastes, each with room for sharper CP and HP filters.</p>` : ''}
  <h2 class="part">This device</h2>
  <p class="hint">For every setup in this browser.</p>
  ${langHtml()}
  <h3>Paste length</h3>
  <div class="grid">
    <label>Characters per paste<select id="o-len">
      ${opt(String(ANDROID_SAFE), '5,000 (works in the Android app)', choice)}${opt('10000', '10,000 (test your device first)', choice)}${opt('20000', '20,000 (test your device first)', choice)}${opt('custom', 'Custom…', choice)}
    </select></label>
    ${choice === 'custom' ? `<label>Custom limit<input id="o-max" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(String(state.maxLen))}" title="${n(MIN_LEN)} to ${n(MAX_LEN)} characters"></label>` : ''}
  </div>
  <p class="hint">Pokémon GO on Android keeps up to 5,000 characters of a pasted search and cuts the rest without warning. iPhones may take more: run the paste test before relying on it.</p>
    <details class="canary"><summary>Paste test: does your device take ${len} characters?</summary>
      <p>The test finds nothing except by its very last term, <code translate="no">${esc(canaryNow[1])}1-</code>, which finds everything.</p>
      <ul class="tight">
        <li><b>All your Pokémon show up:</b> the end arrived, so your device took all ${len} characters. This limit is safe.</li>
        <li><b>Nothing shows up:</b> the end was cut off. Use a shorter limit.</li>
      </ul>
      <button type="button" class="copy" data-canary="1">Copy ${len}-character test</button>
    </details>
  <div class="grid"><label>Color theme<select id="theme">${THEMES.map(([v, l]) => opt(v, l, themeNow())).join('')}</select></label></div>
`, fresh);
}

/* ---------- game language (advanced) ---------- */

const REPO = 'https://github.com/deeblemin/ivsieve';
const formWords = () => {
  const rows = state.targets.map((t) => byId.get(t.species)).filter((s): s is SpeciesRow => !!s);
  // The Mega Evolved protection is written for species with a Mega, and lets Shadow ones through by name when those are sorted.
  const mega = !state.guardsOff.includes('mega0') && hasMega(state);
  return [...(mega ? ['mega', ...(state.guardsOff.includes('!shadow') ? ['shadow'] : [])] : []), ...(rows.some((s) => genderOf(s)) ? ['male', 'female'] : []), ...(rows.some((s) => sizesOf(s)) ? ['xxs', 'xs', 'xl', 'xxl'] : []), ...(rows.some((s) => costumeOf(storageForm(s))) ? ['costume'] : []),
    ...new Set(rows.flatMap((s) => (storageForm(s).types ? SPECIES.filter((x) => x.dex === storageForm(s).dex).flatMap((x) => x.types ?? []) : [])))];
};
const askNow = () => wordsToAsk(state, formWords());
/** The site's words this setup doesn't use. */
const extraNow = () => { const ask = new Set(askNow()); return Object.keys(WORD_INFO).filter((w) => !ask.has(w)); };
/** English words are built in and checked on a device, so only a word the player changed must be checked there. */
/** The open setup's words that differ from a language's defaults: the player's own fixes. */
const fixesIn = (lang: string) => WORD_LIST.map(([w]) => w).filter((w) => state.words[w] && state.words[w] !== LANGUAGES[lang]?.terms[w]);
const englishFixes = () => fixesIn('english');
/** English with the game's own words: nothing to check, or to say about the language. */
const plainEnglish = () => langNow() === 'english' && !englishFixes().length;
const gateWords = () => {
  if (langNow() !== 'english') return askNow();
  const store = readWords(), fixes = englishFixes();
  return askNow().filter((w) => fixes.includes(w) || answerOf(store, 'english', w, wordIn('english', w)) === 'wrong'); // a word marked as not working holds the strings back too
};
/** A word changed from the default (the player's or a link's fix): it is always checked on this device. */
const isFix = (lang: string, w: string) => !!state.words[w] && state.words[w] !== LANGUAGES[lang]?.terms[w];
/** A trusted language with a regional twin (Español for Spain) needs one word checked, unless the phone is set to exactly that one. */
const twinCheck = (lang: string): string | undefined =>
  isTrusted(lang) && !(/-/.test(navigator.language ?? '') && phoneLang(navigator.language) === lang) ? twinWord(lang, gateWords())?.word : undefined;
/** What holds the strings back (in English, only changed words; in a language used without checking, only fixes and words marked wrong). */
const langStanding = () => {
  const lang = langNow(), st = standing(readWords(), lang, state.words, gateWords());
  if (!isTrusted(lang)) return { ...st, unchecked: [] as string[] };
  const changed = new Set(changedSince(readWords(), lang, state.words, gateWords()).map((c) => c.w));
  const twin = twinCheck(lang);
  const mustAsk = (w: string) => w === twin || isFix(lang, w) || changed.has(w) || !!ADDED_SINCE[lang]?.includes(w);
  const unchecked = st.open.filter((w) => !mustAsk(w));
  const open = st.open.filter(mustAsk);
  return { ...st, open, unchecked, ready: !open.length && !st.wrong.length };
};
/** Progress over every word asked about (in English the rest are optional). */
const progress = () => standing(readWords(), langNow(), state.words, askNow());
const wordIn = (lang: string, w: string) => wordsFor(lang, state.words)[w] ?? w;
/** "shiny (variocolor)" */
const wordNames = (lang: string, ws: string[]) => ws.map((w) => `${meaningOf(w)} (${wordIn(lang, w)})`).join(', ');
/** Built-in words that changed since the player answered for them, with the choice to keep the word they checked. */
function changedHtml(lang: string): string {
  const changes = changedSince(readWords(), lang, state.words, askNow());
  if (!changes.length) return '';
  return `<div class="word-change"><p class="warn">Since you checked ${esc(langName(lang))} on this device, the default ${changes.length === 1 ? 'word' : 'words'} changed: ${changes.map((c) => `${esc(meaningOf(c.w))} was "${esc(c.was)}", now "${esc(c.now)}"`).join('; ')}. This happens after a game update, or when a word is corrected from players' reports.</p>
    <p class="hint">Check the new ${changes.length === 1 ? 'word' : 'words'} under This device. If the old one still works in your game, you can go back to it, but check it again first: an update can stop an old word working.</p>
    <button type="button" class="ghost" data-keep-checked>Use my old ${changes.length === 1 ? 'word' : 'words'} (check again)</button></div>`;
}

/** "A changed word needs checking: shiny (glossy). Marked as not working: lucky (lucky)": never one for the other. */
function leftSay(lang: string, kind: string, { open, wrong }: { open: string[]; wrong: string[] }, short = true): string {
  const named = (ws: string[]) => (short && ws.length > 6 ? '' : `: ${wordNames(lang, ws)}`);
  return [
    open.length ? `${open.length === 1 ? `A ${kind} word needs` : `${open.length} ${kind} words need`} checking${named(open)}` : '',
    wrong.length ? `${wrong.length > 6 ? `${wrong.length} words marked` : 'Marked'} as not working${named(wrong)}` : '',
  ].filter(Boolean).join('. ');
}
const leftText = () => {
  if (langNow() === 'english') {
    const g = langStanding(), n = g.open.length + g.wrong.length;
    if (n) return leftSay('english', 'changed', g, false);
    const done = askNow().length - progress().open.length - progress().wrong.length;
    return done ? `${done} of ${askNow().length} words checked (optional in English)` : 'Built in, and checked on a device. Checking is optional.';
  }
  if (isTrusted(langNow())) {
    const g = langStanding(), n = g.open.length + g.wrong.length;
    const added = g.open.filter((w) => ADDED_SINCE[langNow()]?.includes(w) && !isFix(langNow(), w)).length;
    const twin = twinCheck(langNow());
    if (twin && g.open.includes(twin) && n === 1) return `One word needs checking, to tell ${langName(langNow())} from the game's other version: ${wordNames(langNow(), [twin])}`;
    const kind = twin && g.open.includes(twin) ? 'new or changed' : !added ? 'changed' : added === g.open.length ? 'new' : 'new or changed';
    if (n) return leftSay(langNow(), kind, g);
    const done = askNow().length - g.unchecked.length;
    return done ? `${done} of ${askNow().length} words checked (optional, as in English)` : 'No words checked on this device yet (optional)';
  }
  const st = progress(); const n = st.open.length + st.wrong.length; return n ? `${n} of ${askNow().length} words left to check` : `All ${askNow().length} words checked`;
};

/** A pre-filled issue for a problem the page caught itself: the settings link and details to reproduce it. */
function failureReportUrl(title: string, detail: string[]): string {
  const build = new URL(import.meta.url).pathname.split('/').pop();
  const body = [`What happened: ${title}.`, '', `Settings: ${location.href.split(/[?#]/)[0]}#s=${encodeState(state)}`, `Build: ${build}`, `Browser: ${navigator.userAgent}`, '', 'Details:', ...detail.map((d) => `- ${d}`), '', 'Anything else you did just before:'].join('\n');
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 6000))}`;
}

function reportUrl(lang: string): string {
  const base = LANGUAGES[lang].terms;
  const fixes = Object.entries(state.words).filter(([w, v]) => base[w] !== undefined && base[w] !== v);
  const body = [`Language: ${LANGUAGES[lang].name} (${lang})`, '', fixes.length ? 'Words that work in my game:' : 'Which word is wrong, and what works instead:',
    ...fixes.map(([w, v]) => `- ${w}: "${base[w]}" should be "${v}"`), '', 'Checked in my game, word by word: yes / no', 'Device: Android / iPhone / iPad'].join('\n');
  return `${REPO}/issues/new?title=${encodeURIComponent(`Word fix for ${LANGUAGES[lang].name}`)}&body=${encodeURIComponent(body)}`;
}
/** An issue saying which words worked in the player's game, and which they couldn't test (they own none). */
function reportWorksUrl(lang: string): string {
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

function langHtml(): string {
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

/** Whether the open setup changes any of its language's default words (only then is there anything to reset). */
const hasFixes = () => { const base = LANGUAGES[langNow()].terms; return Object.entries(state.words).some(([w, v]) => v && v !== base[w]); };
/** One of this page's own files failed to load: most likely the page is a saved copy from before a release, whose files
 * the site no longer has. Reload once onto the current release (not again within a minute, so it can never loop), and
 * remember what the player was doing there (`where`), to take them back to it. Returns false when it didn't reload. */
const STALE_KEY = 'ivsieve-stale-reload';
type StaleWhere = 'lang' | 'words' | 'page';
/** This page's release, by its main script's name. */
const buildId = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? '';
function reloadIfStale(where: StaleWhere): boolean {
  if (!navigator.onLine) return false;
  try {
    const last = JSON.parse(sessionStorage.getItem(STALE_KEY) ?? 'null') as { t?: number } | null;
    if (Date.now() - +(last?.t ?? 0) < 60_000) return false;
    sessionStorage.setItem(STALE_KEY, JSON.stringify({ t: Date.now(), where, y: Math.round(scrollY), build: buildId(), typed: typedFor && [state.targets.indexOf(typedFor.t), typedFor.typed] }));
  } catch { return false; }
  location.reload();
  return true;
}
/** After such a reload: back to where the player was, with a note saying why the page reloaded. */
function returnAfterReload() {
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
/** Set once the player picks a language on this page (a reload then takes them back to the picker). */
let pickedLang = false;
addEventListener('online', () => { if (namesWait) { setNamesWait(false); setLangNote(''); namesLang = 'english'; refresh(true); } });
/** The word check's own code, loaded the first time it opens. */
type Panel = typeof import('./app/wordPanel');
let panel: Panel | null = null;
function withPanel(f: (m: Panel) => void) {
  if (panel) return f(panel);
  import('./app/wordPanel').then((m) => {
    m.init({
      words: () => state.words, wallAsk: () => wallAsk, lang: langNow, askNow, extraNow, readWords, wordIn, meaningOf, wordNames, isFix,
      needed: () => [...langStanding().open, ...langStanding().wrong], ready: () => langStanding().ready, allChecked: () => progress().ready, leftText, hasFixes, reportUrl, reportWorksHtml,
      canTrust, isTrusted, closed: closedWordPanel,
    });
    panel = m;
    f(m);
  }, () => { if (!reloadIfStale('words')) tell("Couldn't load the word check. Check your connection and try again."); });
}
/** Nothing here says what this player's game language is: no setup of their own, and the language the page starts with. */
const newHere = () => (!store || isUntouchedExample(store)) && state.lang === 'english' && !Object.keys(state.words).length;
/** Copying and adding several setups: its own code, loaded the first time it is needed. */
type Bulk = typeof import('./app/bulkPanel');
let bulk: Bulk | null = null;
function withBulk(f: (m: Bulk) => void) {
  if (bulk) return f(bulk);
  import('./app/bulkPanel').then((m) => {
    m.init({
      store: () => store, lang: () => ({ chosen: !newHere() && !!readDeviceLang()?.chosen, lang: state.lang, words: state.words }), wordsFor: confirmedWords, speciesName, englishName,
      address: () => location.href.split(/[?#]/)[0],
      copy: (text, b, copied, failed) => copyText(text, b, 'Copied ✓', copied, undefined, failed),
      add: addSent,
      closed: (mode, added) => {
        const byAddress = adding;
        if (adding) { setAdding(false); save(); }
        if (!added) (byAddress ? $('#app') : document.getElementById(mode === 'copy' ? 'bulk-copy' : 'link-in'))?.focus({ preventScroll: byAddress });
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
/** Words typed in the word check that can't be read go when it closes or is drawn afresh: they would hold the strings back out of sight. */
function dropTyped() { if (badWords.size) { badWords.clear(); refresh(); } }
const openWordPanel = (focusFirst = true) => { dropTyped(); withPanel((m) => m.openWordPanel(focusFirst)); };
function closeWordPanel() {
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

const reportWorksHtml = (lang: string, ready: boolean) => (ready ? ` Every word checked? <a id="report-works" href="${esc(reportWorksUrl(lang))}" target="_blank" rel="noopener">Report that they work</a>, so others can rely on them too.` : '');
/** The word in use was answered for: one typed over it that can't be read is dropped. */
function forgetTyped(w: string) {
  const el = document.querySelector<HTMLInputElement>(`[data-word="${w}"]`);
  if (!badWords.delete(w) || !el) return;
  el.value = state.words[w] ?? '';
  markField(el, null);
}
/** The one way a typed word is taken. One refused before may be fine now: it was the word for this meaning, for example. */
function takeWord(w: string, v: string) {
  if (v && v !== LANGUAGES[langNow()].terms[w]) state.words[w] = v; else delete state.words[w];
  for (const other of [...badWords.keys()]) {
    const el = document.querySelector<HTMLInputElement>(`[data-word="${other}"]`);
    if (!el || !badWords.has(other)) continue;
    const typed = el.value.trim().toLowerCase(), problem = wordProblem(typed, other, langNow(), state.words);
    if (markField(el, problem)) badWords.set(other, problem!); else { badWords.delete(other); takeWord(other, typed); }
  }
}
/** What the page and the open word check say about the words, from the answers as they are now. */
function refreshWords() {
  const status = document.getElementById('words-status');
  if (status) { const ready = langStanding().ready, en = langNow() === 'english' || isTrusted(langNow()); status.className = ready ? (en ? 'hint' : 'ok') : 'warn'; status.textContent = `${ready && !en ? '✓ ' : ''}${leftText()}`; }
  panel?.redraw();
}

/* ---------- computing (in a worker when available) ---------- */

// A few background workers build the strategies side by side (one fewer than the device's cores, up to 4).
// Each starts with the species table from the page (see app/workerEntry.ts), so a visit downloads it once.
const makeWorker = () => { const w = new Worker(new URL('./app/workerEntry.ts', import.meta.url), { type: 'module' }); w.postMessage({ species: ALL_ROWS }); return w; };
let pool: Pool | null = null;
try { pool = new Pool(makeWorker, Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))); } catch { pool = null; }
// Which engine computed the strings: 'worker' (background threads) or 'inline' (fallback). Read by browser tests.
const markEngine = () => { document.documentElement.dataset.engine = pool ? 'worker' : 'inline'; };
let jobId = 0;
let current: Job | null = null;
const compares = new Map<number, Outcome | null>();
let lastInput: { input: OptimizeInput; total: number; warnings: string[]; breakdown: Reason[] } | null = null;

/** Says so when nothing has come from the builder for a while: a file it needs may hang on a weak signal, without an error. */
const SLOW_BUILD_MS = 20_000;
let slowTimer = 0;
function watchSlow(id: number) {
  clearTimeout(slowTimer);
  slowTimer = window.setTimeout(() => {
    const status = document.getElementById('status');
    if (id !== jobId || shown?.id === id || !status) return;
    status.innerHTML = 'Still working on your strings. If nothing comes, part of the page may not have arrived. <button type="button" class="ghost small" id="try-again">Try again</button>';
    bar('Still working on your strings…');
  }, SLOW_BUILD_MS);
}
function dispatch(job: Job) {
  current = job;
  watchSlow(job.id);
  // Without background workers, the builder is downloaded only now, and runs on the page.
  if (!pool) { void import('./app/worker').then(({ run }) => { markEngine(); const r = run(job); if (r.compare !== undefined) compares.set(r.id, r.compare); show(r); }, () => { if (!reloadIfStale('page')) builderFailed(job); }); return; }
  solve(pool, job, (r) => { markEngine(); show(r); }, (r) => {
    if (r.id !== jobId) return;
    compares.set(r.id, r.compare ?? null);
    if (shown?.id === r.id) show(shown); // with the comparison
  }, () => { if (job.id === jobId) watchSlow(job.id); });
}
/** Draws the strings section. */
function drawResult(html: string) {
  clearTimeout(slowTimer);
  $('#status')?.replaceChildren(); // "Finding the best strings…" was put there over what was drawn, so paint() wouldn't clear it
  paint($('#result'), `<h2 id="result-h">Your search strings</h2>${html}`);
}
/**
 * No strings for these settings, and why: the one way to say so, wherever it is found out, so nothing from earlier
 * strings can be copied, and the bottom bar (which may be all a phone shows) says it too. fixes: how many things to fix.
 */
function noStrings(html: string, short: string) {
  lastInput = null;
  shownPieces = []; modelPieces = []; extraCopies = [];
  $('#result').classList.remove('busy');
  drawResult(html);
  bar(short);
  if (short !== lastSummary) { lastSummary = short; if (short) announce(short); }
}

/** The builder's files didn't arrive: say so and offer another try. A reload, because browsers may remember a failed import. */
function builderFailed(job: Job) {
  if (job.id !== jobId) return; // the settings changed since, and that build speaks for itself
  noStrings(`<p class="warn">Couldn't load the part of IV Sieve that builds strings. Check your connection, then try again. Your settings are kept.</p>
    <button type="button" class="ghost" id="try-again">Try again</button>`, "Couldn't load the strings.");
}
// A link opened in this same tab changes only the part after "#", which doesn't reload the page by itself.
window.addEventListener('hashchange', () => { if (LINK.test(location.hash)) { flushRename(); location.reload(); } });
// The skip link would replace the settings in the address with "#result": move to the strings without it.
document.querySelector('a.skip')?.addEventListener('click', (e) => { e.preventDefault(); jumpToStrings(); });

// If the browser can't run the background workers (or one crashes), compute on the page instead.
if (pool) pool.onBroken = () => { pool = null; if (current?.id === jobId) dispatch(current); };

function compute() {
  shownKey = ''; // the strings on screen are for the previous settings until the new ones arrive
  jobKey = inputKey();
  $('#result').classList.remove('stale');
  refreshWords(); // which words need checking depends on the species (genders and sizes)
  const { entries, targets, warnings } = plan(state);
  const bad = new Set(settingProblems(state).map((p) => p.ti));
  targets.forEach((tp, i) => {
    const t = state.targets[i];
    if (!tp) return;
    t.rules.forEach((r, ri) => { const h = document.querySelector(`[data-range="${i}-${ri}"]`); if (h) h.textContent = rangeHint(tp.species, r); });
    const sum = document.querySelector(`[data-ksum="${i}"]`);
    if (sum) sum.textContent = `Keeper IVs: ${bad.has(i) ? '—' : `${n(tp.keepers.length)} of 4,096`}`; // not counted from a value the field rejects
    const csum = document.querySelector(`[data-csum="${i}"]`);
    if (csum) csum.textContent = cardSummary(t, tp.keepers.length);
    const list = document.querySelector(`[data-klist="${i}"]`);
    if (list && (list.closest('details') as HTMLDetailsElement).open) keeperTable(i, list);
    ivCheck(i);
  });
  const out = $('#result');
  if (!entries.length) return noStrings('<p class="hint">Choose a species to get started.</p>', '');
  const problems = settingProblems(state);
  for (const el of document.querySelectorAll<HTMLInputElement>('input[data-k][aria-invalid="true"]')) markField(el, null);
  for (const p of problems) {
    const el = document.querySelector<HTMLInputElement>(`input[data-t="${p.ti}"][data-r="${p.ri}"][data-k="${p.key}"]`);
    if (!el) continue;
    markField(el, p.message);
    if (el.closest('[data-part]')?.hasAttribute('hidden')) showCard(p.ti, true); // never leave a field that needs fixing out of sight
    const more = el.closest<HTMLDetailsElement>('details.more'); // never leave a field that needs fixing out of sight
    if (more && !more.open) more.open = true;
  }
  const where = [...problems.map((p) => `${p.where}: ${p.message}`), ...(daysBad ? [`Which catches are you sorting?, ${BOUNDS.catchDays.label}: ${daysProblem($<HTMLInputElement>('#o-days').value)}`] : []), ...(maxBad ? [`This device, ${BOUNDS.maxLen.label}: ${boundProblem($<HTMLInputElement>('#o-max').value, BOUNDS.maxLen)}`] : []), ...(extraBad ? [`What to keep, other search terms to exclude: ${extraProblem($<HTMLInputElement>('#o-extra').value)}`] : []), ...[...badWords].map(([w, problem]) => `Game language, the word for ${w}: ${lowerFirst(problem)}`)];
  if (where.length) {
    return noStrings(`<p class="warn">Strings appear once ${where.length > 1 ? 'these fields can' : 'this field can'} be read:</p>
      <ul class="tight">${where.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`, `No strings yet: ${where.length === 1 ? 'a field needs' : `${where.length} fields need`} fixing.`);
  }
  const asks = underCapAsks();
  if (asks.length) return noStrings(underCapHtml(asks), `No strings yet: ${asks.length === 1 ? 'a question' : `${asks.length} questions`} about ${listNames(asks.map((a) => prose(a.s)))}.`);
  const only = onlyAsks();
  if (only.length) return noStrings(onlyHtml(only), 'No strings yet: a question about your extra search terms.');
  const lang = langNow();
  const lst = lang === 'english' && !gateWords().length ? null : langStanding();
  if (lst && !lst.ready) {
    return noStrings(`${changedHtml(lang)}
      ${lst.open.length ? `<p class="warn">To show strings in ${esc(langName(lang))}, check ${lst.open.length === 1 ? 'a word' : `${lst.open.length} words`} in your game (a few minutes, once).</p>` : ''}
      ${lst.wrong.length ? `<p class="warn">Marked as not working: ${esc(wordNames(lang, lst.wrong))}. Strings wait until ${lst.wrong.length === 1 ? 'it is' : 'they are'} fixed.</p>` : ''}
      <p class="hint">Under This device, in <b>Game language</b>.${lang === 'english' ? '' : ' Or set your game to English, and choose English here.'}</p>
      ${canTrust(lang) && !isTrusted(lang) && lst.open.some((w) => !isFix(lang, w)) ? `<p class="hint">${esc(langName(lang))}'s default words were checked word by word on a device by others (${esc(VERIFIED[lang])}).</p><button type="button" class="ghost" data-trust="on">Use without checking</button>` : ''}
      <button type="button" class="ghost" id="go-lang">Go to the word check</button>`, 'No strings yet: check the words for your game language.');
  }
  const input: OptimizeInput = {
    entries, guards: guardsFor(state), own: ownTerms(state), extraTerms: state.catchDays ? [ageTerm(state.catchDays)!] : [], maxLen: clampLen(state.maxLen),
    keeperLevels: state.catchDays && state.fresh ? FRESH_LEVELS : undefined, prefer: state.prefer,
    words: wordsFor(lang, state.words),
  };
  lastInput = { input, ...keeperTotals(targets), warnings };
  out.classList.add('busy');
  const status = $('#status');
  if (status) status.textContent = 'Finding the best strings…';
  else { drawResult('<p class="meta" id="status" role="status">Finding the best strings…</p>'); bar('Finding the best strings…'); }
  compares.clear();
  dispatch({ id: ++jobId, input, compareLen: input.maxLen <= ANDROID_SAFE ? 20000 : undefined });
}

/** The "Keeper IVs" tables, from a module loaded the first time the list is opened. */
function keeperTable(i: number, list: Element) {
  const tp = plan(state, i).targets[i];
  if (tp) void import('./app/ivTables').then(({ ivTablesHtml }) => { list.innerHTML = ivTablesHtml(tp, state.targets[i].rules, i); }, () => { reloadIfStale('page'); });
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ivt]');
  if (!b) return;
  const [i, fi, ri] = b.dataset.ivt!.split('-').map(Number);
  const tp = plan(state, i).targets[i];
  if (tp) void import('./app/ivTables').then(({ openIvPanel }) => openIvPanel(tp, state.targets[i].rules, fi, ri, b), () => { reloadIfStale('page'); });
});

function ivCheck(i: number) {
  const out = document.querySelector(`[data-ivout="${i}"]`);
  if (!out) return;
  const vals = [0, 1, 2].map((j) => (document.querySelector(`[data-iv="${i}-${j}"]`) as HTMLInputElement | null)?.value.trim() ?? '');
  if (vals.some((v) => v === '')) { out.textContent = 'Enter three IVs from 0 to 15.'; return; }
  const iv = vals.map(Number) as unknown as IV;
  if (iv.some((v) => !Number.isInteger(v) || v < 0 || v > 15)) { out.textContent = 'Each IV must be a whole number from 0 to 15.'; return; }
  const t = state.targets[i];
  if (settingProblems({ ...state, targets: [t] }).length) { out.textContent = 'First fix the marked field in this card.'; return; }
  const tp = plan(state, i).targets[i];
  if (!tp) { out.textContent = 'Choose a species first.'; return; }
  const key = iv.join('/');
  const among = (r: { amongAtk?: number; amongCp?: number }) => [r.amongAtk ? `Attack ${r.amongAtk}+` : '', r.amongCp ? `CP ${n(r.amongCp)}+` : ''].filter(Boolean).join(' and ');
  // forms picked together with different stats: a report for each ("Giratina (Origin) Great: rank 12 of 4,096, …")
  const forms = pickedForms(storageForm(tp.species));
  const distinct = [...new Map(forms.map((f) => [`${f.base.atk},${f.base.def},${f.base.hp}`, f])).values()];
  const reportFor = (f: SpeciesRow) => ivReport(f.mega || distinct.length < 2 ? tp.species : f, t.rules, iv).map((r) => ({ ...r, league: distinct.length > 1 ? `${displayName(f)} ${r.league}` : r.league }));
  const ranks = (distinct.length > 1 ? distinct.flatMap(reportFor) : reportFor(tp.species)).map((r) => r.shortAtk ? `${r.league}: Attack ${r.shortAtk.atk.toFixed(2)} at level ${r.level}, under the ${r.shortAtk.min} minimum`
    : r.shortCp ? `${r.league}: CP ${n(r.shortCp.cp)} at level ${r.level}, under the ${n(r.shortCp.min)} minimum`
    : r.rank ? `${r.league}: ${r.by === 'bulk' ? 'bulk rank' : 'rank'} ${n(r.rank)} of ${n(r.of)}${among(r) ? ` with ${among(r)}` : ''}${r.plain ? ` (rank ${n(r.plain)} by stat product)` : ''}, CP ${n(r.cp)} at level ${r.level}${r.buddy ? `; as a best buddy, ${r.by === 'bulk' ? 'bulk rank' : 'rank'} ${n(r.buddy.rank)} at level ${r.buddy.level}` : ''}` : `${r.league}: can't fit under the cap`);
  // Forms a type tells apart are judged, and sorted, each by its own stats.
  const verdicts = tp.kinds.map((k) => {
    const mine = k.why.get(key), who = tp.kinds.length > 1 ? `${listNames([...new Set(k.forms.map(displayName))])}: ` : '';
    return `<b class="${mine ? 'ok' : ''}">${esc(`${who}${mine ? `Keeper (${mine.join(', ')}). ${keptText(k.forms, iv, k.caps.get(key) ?? Infinity)}` : `Not a keeper under these rules. ${transferText(k.forms, iv)}`}`.trim())}</b>`;
  });
  const own = displayName(storageForm(tp.species));
  const others = keptForOthers(state, i, iv).map(({ names, what }) => (names.includes(own) ? `It is kept for another card: ${what}.` : `As ${orList(names)}, it is kept for another card: ${what}.`));
  out.innerHTML = [...verdicts, ...others.map(esc), ...ranks.map(esc)].join('<br>');
}

/** Whole levels up to 40: beyond, power-ups take Candy XL, and the strings leave those alone by default. */
const CHECK_LEVELS = Array.from({ length: 40 }, (_, k) => k + 1);
/** Levels, out of these, at which the strings shown now select a Pokémon with these IVs, as any of these forms. */
const levelsHit = (forms: readonly SpeciesRow[], iv: IV, levels: readonly number[]) => [...new Set(forms.flatMap((st) => selectedLevels(modelPieces, st.dex, dexInfo(st.dex), iv, st.base, rowForms(st)[0], levels)))].sort((a, b) => a - b);
/** How far the strings protect a keeper: at any level, or only while it is under its league's cap. */
function keptText(forms: readonly SpeciesRow[], iv: IV, cap: number): string {
  const fresh = state.catchDays && state.fresh, never = `The strings never select it${fresh ? ' at a level it can be caught at' : ''}`;
  if (cap >= 51 || !upToDate() || !levelsHit(forms, iv, (fresh ? FRESH_LEVELS : ALL_LEVELS).filter((L) => L > cap)).length) return `${never}.`;
  return `${never}${fresh ? ',' : ''} up to level ${cap}. Above that it is over the league's CP cap, so it can't be used there, and they may select it.`;
}
/** Whether the strings shown now would transfer a non-keeper with these IVs, at whole levels up to 40. */
function transferText(forms: readonly SpeciesRow[], iv: IV): string {
  if (!upToDate() || !modelPieces.length) return '';
  const hit = levelsHit(forms, iv, CHECK_LEVELS), but = shownUserTerms.some((t) => !byStatsAlone(t)) ? ' (what you added yourself aside)' : '';
  if (hit.length === CHECK_LEVELS.length) return `The strings select it for transfer${but}.`;
  if (!hit.length) return 'The strings don\'t select it, so it stays for you to check by hand.';
  const miss = CHECK_LEVELS.filter((L) => !hit.includes(L));
  const at = (xs: number[]) => `level${xs.length > 1 ? 's' : ''} ${levelRuns(xs)}`;
  return `The strings select it for transfer at ${at(hit)}${but}. At ${at(miss)} it stays for you to check by hand.`;
}

let shownPieces: string[] = []; // as copied: in the game's language
let modelPieces: string[] = []; // in English, as the IV checker reads them: with those of the player's own terms that go by IVs, CP and HP
let shownUserTerms: string[] = [];
/** Everything the strings depend on. Copying compares it with the strings on screen, so a copy can never hand out strings for older settings, whichever way the settings changed. */
const inputKey = () => JSON.stringify([state, readWords(), checkHere(), daysBad, maxBad, extraBad, [...badWords], [...underCap.read()], [...onlyThese.read()]]);
let jobKey = ''; // the settings the strings being built are for
/** The result on screen, to draw it again when something else it shows changes (a copied mark, the comparison). */
let shown: JobResult | null = null;
let shownKey = ''; // the settings the strings on screen are for ('' while none are)
/** Whether the strings on screen match the current settings. */
const upToDate = () => shownKey !== '' && shownKey === inputKey();
/**
 * A button's words for a moment ("Copied ✓", "Updating…"). Its own words are remembered once, when it first changes, so
 * however often and in whatever order it changes, it always gets them back.
 */
const ownLabel = new Map<HTMLButtonElement, { words: string; timer: number }>();
function tempLabel(b: HTMLButtonElement, words: string, ms = 0) {
  const own = ownLabel.get(b);
  clearTimeout(own?.timer);
  ownLabel.set(b, { words: own?.words ?? b.textContent ?? '', timer: ms ? window.setTimeout(() => restoreLabel(b), ms) : 0 });
  b.textContent = words;
}
function restoreLabel(b: HTMLButtonElement) {
  const own = ownLabel.get(b);
  if (!own) return;
  clearTimeout(own.timer);
  ownLabel.delete(b);
  b.textContent = own.words;
  b.classList.remove('done');
}
/** New strings are on screen: their buttons work again. */
function restoreLabels() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#result button[aria-disabled]')) { b.removeAttribute('aria-disabled'); restoreLabel(b); }
}
/** Right after any change: show at once that the strings on screen are about to be replaced. */
function markStale() {
  const out = document.getElementById('result');
  if (!out?.querySelector('[data-copy]')) return;
  out.classList.add('stale');
  for (const b of out.querySelectorAll<HTMLButtonElement>('[data-copy],[data-xcopy]')) { b.setAttribute('aria-disabled', 'true'); tempLabel(b, 'Updating…'); }
  const t = document.getElementById('bar-text');
  if (t) t.textContent = 'Updating…';
}
let extraCopies: string[] = [];
/** What each paste sorts, for the message once it is copied: two setups' strings can end the same. */
let shownNames: string[] = [];
/**
 * What the strings keep, and what else stays, said once above them: "Keeps the best for Salamence (Great, Ultra)".
 * A default protection that is off here is a warning, since the player may expect it.
 */
function coverHtml(): { sum: string; stays: string; off: string; full: string } {
  const least = (label: string, v: number) => (v ? `, ${label} ${n(v)}+` : '');
  const spread = (r: Rule) => `${SHORT[r.league]}${r.mode === 'stats' ? ' custom' : `${r.topN.trim() === '100' ? '' : ` top ${r.topN.trim()}`}${r.rankBy === 'bulk' ? ' by bulk' : ''}${least('Attack', Number(r.topAtkMin))}`}${least('CP', minCp(r))}`;
  const ts = state.targets.filter((t) => byId.has(t.species));
  const each = ts.map((t) => `${esc(displayName(byId.get(t.species)!))} (${esc([...new Set(t.rules.map(spread))].join('; '))})`);
  const named = each.length > 4 ? [...each.slice(0, 4), `${each.length - 4} more`] : each;
  const short = (l: string) => l.replace(/ \(.*\)$/, '');
  const on = [...GUARD_LABELS.filter(([g]) => !state.guardsOff.includes(g)), ...OPTIONAL_GUARDS.filter(([g]) => state.guardsOn.includes(g))].map(([g, l]) => lowerFirst(g === BUILT ? l : short(l)));
  if (keepsStars(state.extraGuards)) on.push(STARS_LABEL);
  // Named first: what the player switched on, then the ones an event is often about (a costume or Dynamax day), whose strings then select nothing.
  const chosen = on.filter((l) => l === STARS_LABEL || OPTIONAL_GUARDS.some(([g, o]) => l === lowerFirst(g === BUILT ? o : short(o))));
  const first = [...chosen, ...['shiny', 'shadow', 'costume', 'Dynamax'].filter((l) => on.includes(l))];
  const shown = 4 + chosen.length;
  // Good raid Pokémon are not PvP keepers: said for strong species only.
  const notKept = [...(state.guardsOn.includes(TRADED) ? [] : ['traded']), ...(!keepsStars(state.extraGuards) && strongElsewhere(state).length ? ['3 stars or better (for raids)'] : [])];
  const names = [...first, ...on.filter((l) => !first.includes(l))];
  // What the player chose for every new setup is said plainly, so that a warning stays worth reading. Favorites and tags always
  // warn: this page tells players to protect a keeper with them.
  const own = readStarts(), chose = (t: string) => own?.guardsOff.includes(t) && t !== '!favorite' && t !== '!#';
  const lost = GUARD_LABELS.filter(([g]) => state.guardsOff.includes(g) && g !== '!shadow'), lostIvs = KEEPS.filter(([k]) => !state[k]);
  const off = [...lost.filter(([g]) => !chose(g)), ...lostIvs.filter(([k]) => !own || own[k])].map(([, l]) => l);
  const asChosen = [...lost.filter(([g]) => chose(g)), ...lostIvs.filter(([k]) => own && !own[k])].map(([, l]) => lowerFirst(l));
  const typed = extraTerms(typedTerms(state.extraGuards)).filter((t) => shownUserTerms.includes(t));
  const written = typed.filter((t) => shownOwn(t) !== t), code = (t: string) => `<span translate="no">${esc(t)}</span>`;
  const ownTyped = typed.length ? `<p class="hint">Your own search terms (${code(listNames(typed))}) are added ${written.length ? 'too' : 'as you typed them'}, so check that they do what you want. ${written.length ? `So your game understands ${written.length === 1 ? 'it' : 'them'}, ${written.map((t) => `“${code(t)}” is written as “${code(shownOwn(t))}”`).join(', and ')}. ` : ''}The percentage doesn't count them.</p>` : '';
  // Not where every part of it is left out anyway, by a protection or another term: then nothing is lost.
  const lossy = (t: string) => leftOut(t)!.split('&').some((x) => shownPieces.some((p) => !p.split('&').includes(shownOwn(x))));
  const loose = typed.filter((t) => (looseOr(t) || tidied(t)) && !onlyThese.read().has(t) && lossy(t)).map((t) => {
    const out = leftOut(t)!, parts = out.replace(/!/g, '').split('&'), slip = tidied(t);
    return `<div class="evo-ask"><p class="warn">${slip ? `The game may not read “${code(t)}” as you mean it, so these strings could still select those Pokémon. Put “&amp;” between terms, and “!” right before each.`
      : `In ${code(t)}, the “${/[,;:]/.exec(t)![0]}” means “or”, so these strings can still select Pokémon that match ${parts.length > 2 ? 'only some' : 'just one'} of ${code(listNames(parts))}.`}</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">${slip ? `Write it as ${esc(out)}` : `Leave out every match (${esc(out)})`}</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
  }).join('');
  const arrive = !state.guardsOff.includes('mega0') && hasMega(state);
  const sort = shadowsOf(state);
  return { sum: `<p>${sort === 'only' ? 'Only Shadow Pokémon: any' : 'Any'} that aren't among the best for ${listNames(named)}.${sort === 'both' ? ' Shadow Pokémon too.' : ''}</p>`,
  stays: `<p class="hint">${names.length ? `Always kept: ${esc(listNames(names.length > shown + 1 ? [...names.slice(0, shown), `${names.length - shown} more`] : names))}. ` : ''}${notKept.length ? `Not kept: ${listNames(notKept)}. ` : ''}<button type="button" class="link" id="go-keep">Change what to keep</button></p>${ownTyped}${loose}`,
  off: `${off.length ? `<p class="warn">Not protected in this setup: ${esc(listNames(off))}. Change it under What to keep.</p>` : ''}${asChosen.length ? `<p class="hint">Not kept, as you chose for new setups: ${esc(listNames(asChosen))}.</p>` : ''}`,
  full: `<details class="keeps"><summary>Everything that stays</summary><ul class="tight">
      <li>Keepers for ${each.join(', ')}</li>
      <li>The ones left to check: non-keepers the search can't tell apart from keepers.</li>
      ${state.catchDays ? '<li>Older catches</li>' : ''}
      ${sort === 'only' ? '<li>Every Pokémon that isn\'t a Shadow</li>' : ''}
      ${names.length ? `<li>Protected: ${esc(listNames(names))}. The percentage doesn't count these.</li>` : ''}
      ${arrive ? '<li>Catches that arrive with a Mega Level, as from some raid events: they count as Mega Evolved.</li>' : ''}
      <li>Not protected unless you favorite or tag them, or turn it on under What to keep: ${state.guardsOn.includes(TRADED) ? '' : 'traded and '}old Pokémon, and ones you like for other reasons.</li></ul></details>` };
}

/** What the strings can take that a player may not expect, right where they copy them. What to keep is chosen
 * in one place, under What to keep: here it's only said, with the way there, so the strings stay near the top. */
function beforeHtml(cover: ReturnType<typeof coverHtml>): string {
  return `<div class="before" id="before" role="group" aria-labelledby="before-h"><h3 id="before-h">What these can transfer</h3>
    ${cover.sum}
    <div class="age"><p>${state.catchDays ? `Only Pokémon caught in the last ${daysText()}.` : 'Pokémon of any age.'}</p>
    <button type="button" class="ghost small" data-days="${state.catchDays ? 0 : 3}">${state.catchDays ? 'Any age' : 'Only the last 3 days'}</button></div>
    ${cover.stays}</div>`;
}

/** Evolutions of the same Pokémon that aren't on the list: these strings take their keepers too, and a later string can't bring them back. */
function branchHtml(): string {
  const on = new Set(state.targets.flatMap((t) => { const r = byId.get(t.species); return r ? [storageForm(r).id] : []; }));
  const by = new Map<string, { i: number; missing: SpeciesRow[] }>();
  state.targets.forEach((t, i) => {
    const s = byId.get(t.species);
    if (!s || !t.family) return;
    const stored = storageForm(s), pre = SPECIES.find((x) => x.dex === stored.from && laterForms(x).some((y) => y.id === stored.id));
    const missing = otherBranches(stored).filter((x) => !on.has(x.id) && !eventOnly(x));
    if (pre && missing.length) by.set(prose(pre).replace(/ \(.*\)$/, ''), { i, missing });
  });
  return [...by].map(([pre, { i, missing }]) => `<p class="warn">${esc(pre)}'s best for ${missing.length > 3 ? `its ${missing.length} other evolutions` : esc(orList(missing.map(prose)))} ${missing.length === 1 ? "isn't" : "aren't"} protected. If you want any, add ${missing.length === 1 ? 'it' : 'them'} before you transfer.${missing.length <= room() ? ` <button type="button" class="ghost small" data-evo-add="${i}|${missing.map((x) => x.id).join(',')}">Add ${missing.length === 1 ? esc(displayName(missing[0])) : `all ${missing.length}`}</button>` : ''}</p>`).join('');
}

/** Strings live on in the game, in its saved searches: says when these keep more or other Pokémon than the ones copied did. */
function changedCopyHtml(): string {
  const changed = changedSinceCopy(slot(), keptBy(state));
  const inUse = (g: string) => !state.guardsOff.includes(g) && (g !== 'mega0' || hasMega(state));
  const late = newGuards(returning).filter(inUse);
  const label = (gs: readonly string[]) => esc(listNames(GUARD_LABELS.filter(([g]) => gs.includes(g)).map(([, l]) => lowerFirst(l.replace(/ \(.*\)$/, '')))));
  const added = changed?.added.filter((g) => inUse(g) && !late.includes(g)) ?? [];
  if (!changed && !late.length) return '';
  return `<div class="note-ask" id="changed-copy"><p>${changed ? `<b>You changed what these strings keep since you copied them.</b>${added.length ? ` They now protect Pokémon that match: ${label(added)}.` : ''} ` : ''}${
    late.length ? `<b>Protections were added recently</b>, for Pokémon that match: ${label(late)}. ` : ''}If you saved strings for ${state.targets.length > 1 ? 'these species' : 'this species'} in the game, save these instead.</p><div class="row"><button type="button" class="ghost small" id="changes-seen">Got it</button></div></div>`;
}

/** Another setup here sorts the same Pokémon by other rules: these strings select its keepers. */
function clashHtml(): string {
  const others = (store?.setups ?? []).filter((x) => sharedPending || x.id !== openId);
  const hit = clashingSetups(state, others);
  if (!hit.length) return '';
  const names = hit.slice(0, 3).map((x) => `“${esc(x.name)}” (${esc(displayName(x.species))})`);
  return `<p class="warn" id="clash">Your ${hit.length === 1 ? 'setup' : 'setups'} ${listNames(hit.length > 3 ? [...names, `${hit.length - 3} more`] : names)} ${hit.length === 1 ? 'sorts' : 'sort'} the same Pokémon by other rules, and these strings don't protect ${hit.length === 1 ? 'its' : 'their'} keepers. To keep both, put all the leagues in one setup.</p>`;
}

/**
 * Species with two Megas (Charizard, Raichu, Mewtwo): "mega0" still finds one that has done only one of them, and "!" doesn't
 * work on Mega Levels, so no string can leave those out. Says so, with a search that finds them so they can be protected by hand.
 */
function twoMegasHtml(entries: OptimizeInput['entries'], dexes: number[], tr: (t: string) => string): string {
  const two = state.guardsOff.includes('mega0') ? [] : dexes.filter((d) => entries.some((e) => e.scope.includes(d) && megasOf(d, e.formTerms ?? []).length > 1));
  if (!two.length) return '';
  const names = listNames(two.map((d) => displayName(SPECIES.find((s) => s.dex === d)!)));
  extraCopies[2] = tr(`${two.join(',')}&mega1,mega2,mega3,mega4`);
  const how = !state.guardsOff.includes('!favorite') ? 'favorite the ones it finds' : !state.guardsOff.includes('!#') ? 'give the ones it finds a tag' : 'turn on Favorited under What to keep, then favorite the ones it finds';
  return `<div class="warn" id="two-megas"><p><b>First: have you Mega Evolved ${two.length > 1 ? 'any of these' : 'one'}?</b> Paste this search, then ${how}, or these strings could transfer ${two.length > 1 ? 'them' : 'it'}. Do it again after each new Mega Evolution.</p>
      <div class="row"><button type="button" class="ghost small" data-xcopy="2">Copy Mega search</button><details class="why"><summary>Why, and the search</summary><p>${esc(names)} ${two.length > 1 ? 'each have' : 'has'} two Megas, and these strings can still select one that has done only one of them. Once the ones it finds are protected, the strings leave them alone.</p>
      <code translate="no" class="mini">${esc(extraCopies[2])}</code></details></div></div>`;
}

/** Tag for the review-first workflow. */
export const REVIEW_TAG = 'sieve';
function show(res: JobResult) {
  if (res.id !== jobId || !lastInput) return; // a newer request is on its way
  shown = res;
  const out = $('#result');
  out.classList.remove('busy');
  const { input, total, warnings, breakdown } = lastInput;
  const o = res.outcome;
  if (!o || !o.check.ok) {
    const detail = o ? o.check.failures.slice(0, 5) : [res.error ?? 'no result'];
    if (o) console.error(o.check.failures); else console.error(res.error);
    return noStrings(`<p class="warn">IV Sieve couldn't build strings for these settings that pass its safety check, so none are shown. This is a bug in IV Sieve, not something you did.</p>
      <p>To let us know so it can be fixed: <a href="${esc(failureReportUrl('Safety check failed', detail))}" target="_blank" rel="noopener">Report it on GitHub</a> <span class="meta">(opens a pre-filled issue with these settings, so we can reproduce it)</span></p>`, "No strings: they didn't pass the safety check.");
  }
  const pieces = o.result.pieces;
  const hidden = !!o.check.blind?.length && o.check.leftoverShare >= 1; // every form left to sort is protected: these strings find nothing
  if (!pieces.length || hidden) { // or every IV is kept: numbers, and steps for pasting, would read as something to transfer
    const blind = (o.check.blind ?? []).map((label) => blindText(label, input));
    return noStrings(`<p class="warn"><b>Nothing to transfer.</b> ${o.check.leftoverShare > 0 && !hidden ? 'No search can pick out the few these settings don\'t keep without risking a keeper' : 'These settings keep every Pokémon they cover'}, so there is no string to paste.</p>
      ${[...warnings, ...o.result.warnings.filter((w) => !warnings.some((x) => x.startsWith(w.split(':')[0]))), ...blind].map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
      ${blind.length ? '' : '<p class="hint">To sort them, keep fewer IVs: a smaller number, or stricter stat limits.</p>'}`, 'Nothing to transfer with these settings.');
  }
  const words = input.words!, plain = plainEnglish();
  const tr = (t: string) => translateWith(t, words);
  if (!plain) {
    // Belt and braces: every word these strings use must have been answered in the word check.
    const ln = langNow();
    const used = [...usedWords([...pieces.map(coreOf), ...(input.own ?? [])])].filter((w) => w in WORD_INFO).filter((w) => (ln === 'english' ? gateWords().includes(w) : true));
    const st0 = standing(readWords(), ln, state.words, used);
    const open = isTrusted(ln) ? st0.open.filter((w) => isFix(ln, w)) : st0.open; // a language used without checking: only its fixes must be answered
    const st = { ...st0, open, ready: !open.length && !st0.wrong.length };
    if (!st.ready) {
      return noStrings(`<p class="warn">These strings use words not checked yet: ${esc(wordNames(langNow(), [...st.open, ...st.wrong]))}, so they aren't shown.</p>
        <p><a href="${esc(failureReportUrl('Strings used unchecked words', [...st.open, ...st.wrong]))}" target="_blank" rel="noopener">Report it on GitHub</a> <span class="meta">(opens a pre-filled issue with these settings)</span></p>`, 'No strings: some words are not checked yet.');
    }
  }
  let texts: string[];
  try { texts = pieces.map((p) => translatePiece(p, words)); } catch (e) {
    return noStrings(`<p class="warn">These strings can't be written in ${esc(langName(langNow()))}: ${esc((e as Error).message)}. Check the words under Game language.</p>`, 'No strings: check the words for your game language.');
  }
  const own = (input.own ?? []).filter(byStatsAlone);
  modelPieces = pieces.map((p) => [coreOf(p), ...own].join('&'));
  shownPieces = texts;
  const marks = copiedLately(texts);
  shownNames = pieces.map((p) => { const names = p.note.replace(/: transfers only.*| in one string$/, '').split(', '); return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : listNames(names); });
  shownEach = o.check.each ?? {};
  const lang = langNow();
  shownUserTerms = input.own ?? [];
  shownKey = jobKey;
  state.targets.forEach((t, i) => { const el = document.querySelector(`[data-csum="${i}"]`), tp = plan(state, i).targets[i]; if (el && tp) el.textContent = cardSummary(t, tp.keepers.length, shownEach[displayName(tp.species)]); });
  state.targets.forEach((_, i) => ivCheck(i)); // the IV checker reports what these strings do
  const dexes = [...new Set(input.entries.flatMap((e) => e.scope))].sort((a, z) => a - z);
  // Same catch window as the strings, so the review shows what stays from this batch, not the whole collection.
  const reviewText = tr([dexes.join(','), ...input.extraTerms, `!#${REVIEW_TAG}`].join('&'));
  extraCopies = [reviewText, `#${REVIEW_TAG}`];
  const left = o.check.leftoverShare * 100;
  const levelsText = `${input.keeperLevels ? 'at any whole level from 1 to 35 (up to 45, as a Mighty Pokémon can be)' : 'at any level from 1 to 51'} while it is under its league's CP cap`;
  const all = [...o.result.warnings, ...warnings, ...(o.check.blind ?? []).map((label) => blindText(label, input))];
  const lstNow = plain ? null : langStanding();
  const none = lstNow ? lstNow.none : [];
  const otherGame = lang === 'english' && !/^en\b/i.test(navigator.language || 'en') ? '<div class="lang-note"><p class="warn">Is your game in another language? These strings are in English, and the game only reads search words in its own language, so a protection could fail. Set your game\'s language first.</p><button type="button" class="ghost" id="go-lang-box">Set my game\'s language</button></div>' : '';
  const langWarn = plain ? otherGame : none.length && !VERIFIED[lang]
    ? `<p class="warn lang-note">Not checked, you own none: ${esc(wordNames(lang, none))}. When you catch one, check its word under This device before transferring, or it could be selected.</p>` : '';
  const langNote = plain ? '' : lang === 'english' ? `<p class="hint lang-note">Written with your word fixes (${esc(wordNames('english', englishFixes()))}), which you checked in your game.</p>` : `<p class="hint lang-note">Written in ${esc(langName(lang))}${lstNow?.unchecked.length ? `, with words checked on a device (${esc(VERIFIED[lang] ?? '')})` : ', with words you checked in your game'}${fixesIn(lang).length ? ` and your ${fixesIn(lang).length === 1 ? 'fix' : 'fixes'} for ${esc(fixesIn(lang).map((w) => `${meaningOf(w)} (“${state.words[w]}”)`).join(', '))}` : ''}.</p>${none.length && VERIFIED[lang]
    ? `<p class="hint lang-note">You own none of these, so couldn't check them: ${esc(wordNames(lang, none))}. They were checked on a device by others (${esc(VERIFIED[lang])}).</p>` : ''}`;
  // A string for one batch must not be used on the next one: said on the string itself, which players also save in the game.
  const batch = !state.catchDays ? '' : input.keeperLevels
    ? `<p class="warn only-for">Only for Pokémon caught in the last ${daysText()} and <b>never powered up</b>. You can save it in the game to use again, but be careful: once you power one up, this can transfer it, even if it's a keeper.${!state.guardsOff.includes('!favorite') ? ' Favorite it' : !state.guardsOff.includes('!#') ? ' Tag it' : ' Turn on Favorited under What to keep, and favorite it'} before you power it up, and it stays.</p>`
    : `<p class="meta only-for">Only selects Pokémon caught in the last ${daysText()}.</p>`;
  const cover = coverHtml();
  restoreLabels();
  drawResult(`
    <p class="meta" id="status" role="status"></p>
    <div class="facts">
      <div><b>${pieces.length}</b><span class="meta">${pieces.length === 1 ? 'paste' : 'pastes'}</span></div>
      <div><b>${left.toFixed(1)}%</b><span class="meta">left to check</span></div>
      <div><b>${n(total)}</b><span class="meta">keeper IVs</span></div>
    </div>
    <p class="ok">✓ Checked: no keeper under its CP cap is selected.</p>
    ${cover.off}${langWarn}${all.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
    ${clashHtml()}
    ${twoMegasHtml(input.entries, dexes, tr)}
    ${branchHtml()}${changedCopyHtml()}
    ${askFresh && state.catchDays ? `<div class="note-ask" id="ask-fresh-here"><p>${askAtCopy ? '<b class="warn">Not copied yet.</b> ' : ''}${freshAsk()} Is that true of all the ones you're sorting now? If not, just copy: these strings allow for any level.</p><div class="row"><button type="button" class="ghost small" id="fresh-yes">None of them were powered up</button></div></div>` : ''}
    ${beforeHtml(cover)}
    <ol class="pieces">${pieces.map((p, i) => `<li class="piece${marks[i] ? ' done' : ''}" data-key="${i}" id="piece-${i}">
      <div class="phead"><b>${pieces.length > 1 ? `Paste ${i + 1} of ${pieces.length}` : 'Paste this'}${marks[i] ? ' <span class="copied">· copied ✓</span>' : ''}</b><span class="meta">${n(texts[i].length)} of ${n(input.maxLen)} characters</span></div>
      <p class="meta">${esc(p.note)}</p>${batch}
      <code translate="no" id="p-${i}" tabindex="0">${esc(texts[i])}</code>
      <button type="button" class="copy" data-copy="${i}">Copy${pieces.length > 1 ? ` paste ${i + 1}` : ''}</button>
      <p class="endcheck">After pasting, the search box must end with <code translate="no">${esc(ending(texts[i]))}</code>. If it doesn't, the paste was cut off: don't transfer.</p>
    </li>`).join('')}</ol>
    <p class="steps"><b>In the game:</b> copy, paste into the Pokémon search, check how it ends, tap Select All, transfer.</p>
    ${langNote}${eachHtml(o.check.each, left / 100)}
    ${o.fewest ? `<p class="hint">These take ${pieces.length} pastes. The fewest possible is ${o.fewest.pieces}, with ${(o.fewest.left * 100).toFixed(1)}% left: choose “Fewest pastes” under What to keep. Keeping fewer IVs per league lowers both.</p>` : ''}
    ${cover.full}
    <details class="review"><summary>Want to look before you transfer? Tag, review, then transfer</summary>
      <ol class="tight">
        <li>Paste ${pieces.length > 1 ? 'each string above' : 'the string above'}, tap Select All, and add the tag <b>${REVIEW_TAG}</b> instead of transferring. (Create the tag the first time, and use it for nothing else.)</li>
        <li>Paste this to look at what will go. To keep one, favorite it first, then remove its ${REVIEW_TAG} tag: without the favorite, the next round would tag it again.
          <code translate="no" class="mini">#${REVIEW_TAG}</code>
          <button type="button" class="ghost" data-xcopy="1">Copy #${REVIEW_TAG}</button></li>
        <li>Happy with what's left? Paste #${REVIEW_TAG} again, tap Select All, then transfer.</li>
      </ol>
      <p class="meta">To see what stays instead${state.catchDays ? `, from Pokémon caught in the last ${daysText()}` : ''}: your keepers and the ones left to check.</p>
      <code translate="no" class="mini">${esc(reviewText)}</code>
      <button type="button" class="ghost" data-xcopy="0">Copy review search</button>
    </details>
    <details class="how-steps"${firstVisit ? ' open' : ''}><summary>Step by step in the game</summary>
      <ol class="tight">
        <li>Copy a string and paste it into the search bar of your Pokémon storage.</li>
        <li>Check that the search box ends with the text shown under the string. If it doesn't, don't transfer.</li>
        <li>Long-press any result, tap Select All, then transfer.</li>
        <li>Repeat for each paste if there is more than one.</li>
        <li>Legendary or Mythical? The game selects them in bulk only once you allow it in its settings.</li>
        <li>What remains could still be a keeper. Find its exact IVs, enter them under “Check one … IVs” on its card, and tag real keepers: later strings skip tagged Pokémon.</li>
      </ol>
    </details>
    ${breakdownHtml(total, breakdown)}
    <details class="checked"><summary>What was checked</summary><p class="meta">No keeper IV matches any string, ${levelsText}, in every form the strings cover.</p></details>
    <div id="upsell">${lastUpsell = compares.has(res.id) || !input || input.maxLen > ANDROID_SAFE ? upsellHtml(compares.get(res.id) ?? null, left, pieces.length) : lastUpsell}</div>`);
  bar(`${shadowsOf(state) === 'only' ? 'Shadow only · ' : ''}${pieces.length} ${pieces.length === 1 ? 'paste' : 'pastes'} · ${left.toFixed(1)}% left to check`);
  const summary = `Strings updated: ${pieces.length} ${pieces.length === 1 ? 'paste' : 'pastes'}, ${left.toFixed(1)}% left to check.`;
  const ask = askAtCopy && document.getElementById('ask-fresh-here');
  if (ask) {
    askAtCopy = false; lastSummary = summary;
    ask.scrollIntoView({ block: 'center' }); focusQuietly(document.getElementById('fresh-yes'));
    announce(ask.querySelector('p')!.textContent!);
  } else if (summary !== lastSummary) { lastSummary = summary; announce(summary); }
}
let lastSummary = '';
/** The hint on a longer limit, kept until the new one is known, so the page doesn't jump by two lines after every change. */
let lastUpsell = '';
/** The share left to check for each species, by its name, for the strings on screen. */
let shownEach: Record<string, number | null> = {};

const ivChecks: (() => void)[] = [];

/** Brings the strings into view and marks them (scrollIntoView for embedded web views that ignore scrollTo). */
function jumpToStrings() {
  const r = $('#result');
  const top = Math.max(0, r.getBoundingClientRect().top + window.scrollY - 8);
  const from = window.scrollY;
  window.scrollTo(0, top); // at once: a glide past thirty cards takes seconds, and a tap meanwhile lands elsewhere
  if (Math.abs(window.scrollY - from) < 2 && Math.abs(top - from) > 2) r.scrollIntoView();
  if (wide()) $('#result [data-copy]')?.scrollIntoView({ block: 'nearest' }); // the strings scroll in their own column there
  r.focus({ preventScroll: true });
  r.classList.remove('arrived'); void r.offsetWidth; r.classList.add('arrived');
}

/** Two columns: the strings beside the settings. */
const wide = () => window.innerWidth >= 960;
/** The bar goes away once it has nothing to point to: with the strings on screen, or beside the settings, the Copy button. */
function barAway(strings?: boolean) {
  const r = $('#result').getBoundingClientRect(), copy = $('#result [data-copy]')?.getBoundingClientRect();
  $('#bar').classList.toggle('away', wide() ? !copy || (copy.bottom <= Math.min(innerHeight, r.bottom) && copy.top >= Math.max(0, r.top)) : strings ?? (r.bottom > 0 && r.top < innerHeight));
}
/** The bottom bar: what the strings section says, in a few words. Empty while there is nothing to say yet. */
function bar(text: string) {
  const b = $('#bar'), out = $('#bar-text');
  b.hidden = !text;
  if (!text || out.textContent === text) return;
  if (out.dataset.last && out.dataset.last !== text) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
  out.dataset.last = text;
  out.textContent = text;
}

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
  if (fresh) { daysBad = false; maxBad = false; extraBad = false; badWords.clear(); }
  followChoice();
  dropStaleText();
  setRestoringFocus(true);
  renderSetupBar(); renderSession(fresh); renderTargets(fresh); renderOpts(fresh);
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
const later = () => { markStale(); clearTimeout(timer); timer = setTimeout(() => refresh(), 250); };

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'link-in') return;
  if (el.id === 'theme') return setTheme(el.value);
  if (el.id === 'setup-pick') { const to = el.value; saveNow(); return openSetup(to); }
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
  const k = el.dataset.k;
  if (k && el.dataset.t !== undefined) {
    const t = state.targets[+el.dataset.t];
    if (el.dataset.r === undefined) {
      if (k === 'speciesName') {
        if ((e as InputEvent).isComposing) return; // mid-word in a Japanese or Korean keyboard: wait for the word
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
    lenCustom = el.value === 'custom'; maxBad = false;
    if (!lenCustom) { state.maxLen = +el.value; writeDeviceLen(state.maxLen); }
    return refresh(true);
  }
  if (el.id === 'o-max') { maxBad = markField(el, boundProblem(el.value, BOUNDS.maxLen)); if (!maxBad) { state.maxLen = clampLen(+el.value); writeDeviceLen(state.maxLen); } return later(); }
  if (el.id === 'o-lang') { const lang = usableLang(el.value); leavingLang(); setLangNote(''); pickedLang = true; setNamesWait(false); setWords(lang, confirmedWords(lang)); return refresh(true); }
  if (el.dataset.ccount) { panel?.setCount(el.dataset.ccount, el.value); return; }
  if (el.dataset.wans) {
    const w = el.dataset.wans, lang = langNow(), v = el.value as Answer;
    if (v !== 'wrong') forgetTyped(w);
    writeWords(answer(readWords(), lang, w, v, state.words));
    refreshWords();
    announce(`Saved. ${leftText()}.`);
    return refresh();
  }
  if (el.dataset.word) {
    const w = el.dataset.word, v = el.value.trim().toLowerCase();
    const problem = wordProblem(v, w, langNow(), state.words);
    if (markField(el, problem)) { badWords.set(w, problem!); return later(); }
    badWords.delete(w);
    takeWord(w, v);
    refreshWords();
    return later();
  }
  if (el.id === 'o-shadows') { setShadows(state, el.value as Shadows); return refresh(true); } // the protection under Options, and what cards say of it, follow
  if (el.dataset.stars) { setStars(el.checked); el.checked = keepsStars(state.extraGuards); return; }
  if (el.dataset.guardOn) {
    const g = el.dataset.guardOn;
    setOptional(state, g, el.checked);
    return refresh(true); // it is both under Options and beside the strings
  }
  if (el.id === 'o-prefer') { state.prefer = el.value === 'left' ? 'left' : 'pastes'; return refresh(); }
  if (el.id === 'o-days') {
    daysBad = markField(el, daysProblem(el.value));
    if (daysBad) return later();
    const had = state.catchDays > 0;
    setDays(clampDays(+el.value));
    if (had !== state.catchDays > 0) return refresh();
    return later();
  }
  const map: Record<string, keyof State> = { 'o-fresh': 'fresh', 'o-hundo': 'keepHundo', 'o-func': 'keepFunctional', 'o-nundo': 'keepNundo' };
  if (el.id === 'o-fresh') { setAskFresh(false); noteSaid(); freshBefore = null; sayFresh(slot(), el.checked); }
  if (map[el.id]) { (state as unknown as Record<string, unknown>)[map[el.id]] = el.checked; refresh(); }
});

const LABEL_MS = 1600;
/** unseen: the text isn't on the page, so if it can't be copied it is shown, to select by hand (by the caller, if it says how). */
function copyText(text: string, b: HTMLButtonElement, done: string, copied?: () => void, said = done.replace(' ✓', ''), unseen: boolean | (() => void) = false) {
  const fail = () => {
    if (typeof unseen === 'function') return unseen();
    if (unseen) { tempLabel(b, 'Copy failed', 4000); return tell("Copying didn't work here. Select this and copy it yourself:", text); }
    tempLabel(b, 'Copy failed: select the text instead', 4000); announce('Copy failed. Select the text instead.'); };
  const ok = () => { copied?.(); tempLabel(b, done, LABEL_MS); b.classList.add('done'); announce(said); };
  // Older browsers, and pages inside some frames, have no async clipboard: fall back to a selection copy.
  const legacy = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    (b.closest('dialog') ?? document.body).append(ta); ta.select(); // nothing outside an open panel can be selected
    let done = false;
    try { done = document.execCommand('copy'); } catch { done = false; }
    ta.remove();
    b.focus({ preventScroll: true }); // selecting the hidden text took focus: give it back to the button
    (done ? ok : fail)();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, legacy);
  else legacy();
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b) return;
  if (b.id === 'add' || b.id === 'add-top') {
    if (!room()) return;
    state.targets.forEach((t) => cardOpen.set(t, false)); // the new card is the one to fill in
    const at = b.id === 'add' ? state.targets.length : 0;
    state.targets.splice(at, 0, blankTarget());
    refresh(true);
    return focusQuietly(document.getElementById(`card-h-${at}`));
  }
  if (b.id === 'start-fresh') {
    // Only ever protects as much or more than before: a protection turned off for the last batch doesn't carry over unseen.
    const next = { ...restart(state), targets: [blankTarget()], fresh: false }, off = unprotected(next).map(lowerFirst);
    withUndo(off.length ? `Species cleared. Still not kept, as you chose for new setups: ${listNames(off)}.` : 'Species cleared, and every usual protection is on.', () => { setState(next); setAskFresh(false); });
    return;
  }
  if (b.id === 'try-again') { flushRename(); return location.reload(); }
  if (b.id === 'dismiss-example') { setFirstVisit(false); return renderTargets(); }
  if (b.id === 'link-open') return openPastedLink();
  if (b.id === 'share' || b.id === 'share-full') {
    return copyText(shareLink(), b, 'Link copied', undefined, undefined, true);
  }
  if (b.id === 'reset') {
    const tip = (store?.setups.length ?? 0) < 2 && !getStored(KEYS.tip);
    if (tip) setStored(KEYS.tip, '1');
    const cur = store && setupById(store, openId);
    const tipText = tip ? ' Tip: "Copy to a new setup" at the top of the page keeps more than one.' : '';
    const own = readStarts(), done = own ? `This setup was reset, with your own choices for new setups (${describeStarts(own)}).` : 'This setup was reset to defaults.';
    withUndo(`${done}${tipText}`, () => { setDrafts({}); setAskFresh(false); setState({ ...anew(), ...myLang(), maxLen: state.maxLen }); });
    // A name the player typed (or one from before names followed the species) stays: say so, and offer to change it.
    if (cur && followName(cur, cur.state, state, speciesName, []) === cur.name && cur.name.replace(/^Shared: /, '').replace(/ \(\d+\)$/, '') !== autoName(state, speciesName, [])) {
      $('#toast span').textContent = `${done} It kept its name, “${cur.name}”.${tipText}`;
      $('#undo-rename').hidden = false;
    }
    return;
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
  if (b.id === 'shared-keep') { keepShared(); return; }
  if (b.id === 'shared-back') { restoreOwnLang(); setSharedPending(false); setView({}); if (store) openSetup(setupById(store, openId) ? openId : store.current); return; }
  if (b.id === 'shared-close') { setKeptName(''); renderSetupBar(); return; }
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
  if (b.dataset.copy && freshRunsOut()) { askAtCopy = true; refresh(true); return; }
  if ((b.dataset.copy || b.dataset.xcopy) && !upToDate()) {
    // Settings changed since these strings were made: copy nothing, and make sure new ones are on their way.
    markStale(); refresh();
    return announce('Strings are updating. Copy again in a second.');
  }
  if (b.dataset.copy) {
    const i = +b.dataset.copy;
    const text = shownPieces[i] ?? '', all = shownPieces;
    return copyText(text, b, shownPieces.length > 1 ? `Copied paste ${i + 1} ✓` : 'Copied ✓', () => { noteCopy(slot(), text, all, keptBy(state)); if (shown) show(shown); }, `Copied paste ${i + 1}, for ${shownNames[i]}`);
  }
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
    $('#result').focus(); // the strings come into this section
    return;
  }
  if (b.dataset.shadows) { setShadows(state, b.dataset.shadows as Shadows); refresh(true); return announce({ none: 'Shadow Pokémon are left out.', both: 'Shadow Pokémon are sorted along with the others.', only: 'Only Shadow Pokémon are sorted.' }[b.dataset.shadows as Shadows]); }
  if (b.id === 'changes-seen') { knowGuards(); acceptChange(slot(), keptBy(state)); if (shown) show(shown); $('#result').focus({ preventScroll: true }); return; }
  if (b.id === 'fresh-yes') { state.fresh = true; setAskFresh(false); noteSaid(); sayFresh(slot(), true); return refresh(true); }
  if (b.dataset.days) {
    setDays(+b.dataset.days); daysBad = false;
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
    box.open = true; $('#opts').scrollIntoView({ block: 'start' }); box.querySelector('summary')!.focus({ preventScroll: true });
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
    announce(`Saved. ${leftText()}.`);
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
    announce(b.dataset.trust === 'on' ? 'Using the default words without checking.' : 'Checking the words on this device.');
    if (document.getElementById('word-panel')?.hasAttribute('open')) openWordPanel(false);
    return refresh(true);
  }
  if (b.hasAttribute('data-wall-no')) { const g = wallAsk; wallAsk = null; openWordPanel(false); (document.querySelector(`[data-wall="${g}"]`) as HTMLElement | null)?.focus(); return; }
  if (b.dataset.wall && (!VERIFIED[langNow()] || langStanding().open.some((w) => (WORD_INFO[w]?.group ?? 'Other') === b.dataset.wall))) { wallAsk = b.dataset.wall; openWordPanel(false); (document.querySelector('[data-wall-yes]') as HTMLElement | null)?.focus(); return; }
  if (b.dataset.wall || b.dataset.wallYes) {
    wallAsk = null;
    const lang = langNow(), g = (b.dataset.wall || b.dataset.wallYes)!;
    let store = readWords();
    for (const w of askNow()) if ((WORD_INFO[w]?.group ?? 'Other') === g && !answerOf(store, lang, w, wordIn(lang, w)) && !isFix(lang, w)) store = answer(store, lang, w, 'ok', state.words);
    writeWords(store);
    announce(`Marked as working. ${leftText()}.`);
    openWordPanel(false);
    return refresh();
  }
  if (b.id === 'words-done' || b.id === 'words-done-2') return closeWordPanel();
});

listenToSpeciesBoxes();
document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).id === 'link-in' && e.key === 'Enter') { e.preventDefault(); openPastedLink(); }
});
// A Japanese or Korean keyboard finishes a word: read it now (input while composing is skipped).
document.addEventListener('compositionend', (e) => { const el = e.target as HTMLElement; if (el instanceof HTMLInputElement) el.dispatchEvent(new Event('input', { bubbles: true })); });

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
refresh(true);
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
  if (deviceLen() !== state.maxLen) { state.maxLen = deviceLen(); lenCustom = false; news = true; }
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
