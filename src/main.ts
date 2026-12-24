import './style.css';
import { acceptChange, changedSinceCopy, copiedLately, digest, keptBy, knowGuards, moveCopies, newGuards, noteCopy } from './app/copies';
import { NO_LIMITS, addLeague, dropRules, setSpecies, snapshot } from './app/cards';
import { ALL_LEVELS } from './engine/cpm';
import { bestStats } from './engine/stats';
import { selectedLevels } from './engine/levels';
import { coreOf } from './engine/piece';
import { formPasses } from './engine/forms';
import { byStatsAlone } from './engine/simulate';
import type { IV } from './engine/types';
import { ALL_ROWS, SPECIES, bothNames, costumeOf, coveredCells, coveredLine, displayName, dexInfo, earlierDex, formBases, formTerms, genderOf, kindsOf, lineDex, megasOf, pickedForms, rowForms, sizesOf, regionOf, storageForm, type SpeciesRow } from './data';
import {
  ANDROID_SAFE, CAPS, MAX_DAYS, MAX_RULES, MAX_TARGETS, ageTerm, clampDays, FRESH_LEVELS, GUARD_LABELS, LEAGUES, LEN_PRESETS, MAX_LEN, MIN_LEN, SHORT,
  blankTarget, clampLen, extraTerms, inLeague, BUILT, OPTIONAL_GUARDS, TRADED, ownTerms, setOptional, setShadows, shadowsOf, keepsStars, leftOut, looseOr, onlyTerms, turnedAround, starsApart, tidied, minCp, typedTerms, withStars, spreadName, decodeState, encodeState, isGameWord, linkValue, example, guardsFor, linksIn, migrate, rule, type League, type Rule, type Shadows, type State, type Target,
} from './app/state';
import { askLeagues, earlierStages, eventOnly, evolutionStages, laterForms, otherBranches, shortOfCap, topCp, topLevel, withMegas } from './app/evolve';
import { CONFIDENT, byId, clashingSetups, findSpecies, hasMega, ivReport, keeperTotals, keptForOthers, plan, rangeHint, searchScored, settingProblems, splitShadow, strongElsewhere, type Reason } from './app/plan';
import type { OptimizeInput } from './app/optimize';
import { canary, type Outcome } from './app/strategy';
import type { Job, JobResult } from './app/worker';
import { Pool, solve } from './app/pool';
import { keepingFocus, paint } from './app/paint';
import {
  MAX_NAME, MAX_SETUPS, addSetup, addSetups, autoName, byId as setupById, canonical, deleteSetup, fresh, isUntouchedExample, matchSetup, reconcile,
  cleanName, followName, relabelName, removeAdded, renameSetup, restoreSetup, uniqueName, updateSetup, type Incoming, type Setup, type Store,
} from './app/setups';
import { startAnalytics } from './app/analytics';
import {
  KEYS, addressOf, carryFresh, forgetAddress, freshHolds, get as getStored, isTabAddress, readStore, rememberAddress, sayFresh, set as setStored, setTabSetup, storageWorks, tabSetup, writeStore,
} from './app/setupStore';
import { KEEPS, adjustForNewcomer, langLine, lowerFirst, noteLines, unprotected, wordDiff, type Adjusted } from './app/linkSafety';
import { STARTS_KEY, describeStarts, readStarts, restart, sameStarts, startsOf, writeStarts } from './app/starts';
import { longLink, shortLink } from './app/zip';
import { n } from './app/num';
import { BOUNDS, boundProblem, daysProblem, extraProblem, halfWidth } from './app/fields';
import { ADDED_SINCE, LANGUAGES, TERMS_BUILT, VERIFIED, WORD_LIST, langName, phoneLang, translateOwn, translatePiece, translateWith, twinWord, usableLang, wordsFor } from './app/i18n';
import { WORDS_KEY, WORD_INFO, answer, answerOf, changedSince, fromOldConfirmations, parseWordStore, playerFixes, standing, usedWords, wordProblem, wordsToAsk, type Answer, type WordStore } from './app/wordCheck';

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/* ---------- settings and named setups ---------- */

/** This tab's view of the saved setups (null: nothing saved on this device yet). */
let store: Store | null = readStore();
/** Someone (as the page opened) who used this before today, whose strings saved in the game may lack later protections. */
const returning = !!store && !isUntouchedExample(store);
if (!returning) newGuards(false); // knows them all from the start
/** The setup this tab has open. */
let openId = '';
/** A shared link whose settings match none of the saved setups: shown, but saved only once the player keeps or edits it. */
let sharedPending = false;
/** After keeping a shared link: its name, for the note at the top. */
let keptName = '';
/** A link that couldn't be read (cut off when copied, for example): said at the top instead of silently ignored. */
let brokenLink = false;
// A link in short form becomes the long one it stands for before anything reads the address. What isn't one, or a link cut off
// right after its "=", is said to be unreadable like any other damaged link (see boot).
const given = new URLSearchParams(location.hash.slice(1)), zipped = given.has('s') ? null : given.get('z');
if (zipped) {
  try { history.replaceState(null, '', `${location.pathname}#s=${longLink(linksIn(`#z=${zipped}`)[0].value)}`); } catch { brokenLink = true; }
} else brokenLink = /^#[sz]=$/.test(location.hash);
/** The open setup's name when another tab deleted it: its settings stay on screen until kept or left. */
let deletedName = '';
/**
 * What's on screen, as opposed to which setup it's saved in: replaced only when the player goes to other settings
 * (opening a setup, going back from a link). Undo holds it, so it can tell whether it still applies.
 */
let view = {};
/** The settings the fields on screen were drawn for: when other settings take their place (another setup, Undo, a change from
 * another tab), text typed but not taken yet goes too. Otherwise fields keep it, with its error, however often they are redrawn. */
let drafts = {}, drawnDrafts = drafts;
let canStore = storageWorks();
/** The setup an opened address belonged to before (an old bookmark of this device's own page), named in the note about it. */
let ownLink = '';
/** The address is that of a setup deleted since. */
let goneLink = false;
/** The open setup was saved as "never powered up", some time ago: the page asks whether that is true of the catches there now. */
let askFresh = false;
/** What it was said about, for the question. */
let askWhy: 'earlier' | 'fewer' = 'earlier';
/** Copy was refused until it is answered: brought into view with the new strings. */
let askAtCopy = false;
/** True on a first visit (nothing saved and no shared link): the page shows an example to start from. */
let firstVisit = false;
/** Fields the page can't read right now (the strings wait for them). */
let daysBad = false;
let maxBad = false;
let extraBad = false;
/** "Never powered up" as ticked before the days were cleared, to put back when they're entered again in the same settings. */
let freshBefore: { st: State; on: boolean } | null = null;
/** What is wrong with a word typed in the word check, by the word it is for. */
const badWords = new Map<string, string>();
/** Another game language, or other words for it. What couldn't be read in a word's field goes with the words it was typed over. */
function setWords(lang: string, words: State['words']) { state.lang = lang; state.words = { ...words }; badWords.clear(); }
/** What was made safe, or worth knowing, in settings opened from someone else's link (shown in the note at the top). */
let linkNote: Adjusted | null = null;
/** Set while the player is asked to confirm that a link's word fixes replace their own (which can't be brought back). */
let confirmReplace = false;
/** The word group whose "Mark as working" is waiting for a yes (in a language not checked on a device). */
let wallAsk: string | null = null;
/** The device's own fixes for a link's language, from before switching to it, so switching back restores them. */
let fixesBefore: Record<string, string> | null = null;

/* ---------- the game language: one per device, not per setup ---------- */
const LANG_KEY = 'ivsieve-lang';
/** The player's game language and word fixes on this device; chosen is false until they pick one or follow a link.
 * fixes keeps each language's own fixes, so switching to another language for a while loses none. Links carry only
 * the language in use and its fixes. */
interface DeviceLang { lang: string; words: Record<string, string>; chosen: boolean; fixes?: Record<string, Record<string, string>> }
let sessionLang: DeviceLang | null = null; // in case storage is unavailable
function readDeviceLang(): DeviceLang | null {
  if (sessionLang) return sessionLang;
  try {
    const v = JSON.parse(localStorage.getItem(LANG_KEY) ?? 'null');
    if (!v || typeof v !== 'object' || typeof v.lang !== 'string') return null;
    const m = migrate({ lang: v.lang, words: v.words }); // the same checks as any settings: known language, typeable words
    const fixes: Record<string, Record<string, string>> = {};
    if (v.fixes && typeof v.fixes === 'object') for (const [l, ws] of Object.entries(v.fixes).slice(0, 40)) { const f = migrate({ lang: l, words: ws }); if (f.lang === l && Object.keys(f.words).length) fixes[l] = f.words; }
    return { lang: m.lang, words: m.words, chosen: v.chosen !== false, fixes };
  } catch { return null; }
}
/** whole: exactly this, as it was before (Undo), rather than on top of the fixes kept for other languages. */
function writeDeviceLang(d: DeviceLang, whole = false) {
  const fixes = { ...(whole ? {} : readDeviceLang()?.fixes ?? {}), ...d.fixes };
  if (Object.keys(d.words).length) fixes[d.lang] = { ...d.words }; else delete fixes[d.lang];
  d = { ...d, fixes };
  try { localStorage.setItem(LANG_KEY, JSON.stringify(d)); sessionLang = null; } catch { sessionLang = d; }
}
/** The device's language, set up on first run from the setup last open here (setups used to keep their own). */
function deviceLang(): DeviceLang {
  const d = readDeviceLang();
  if (d) return d;
  const cur = store && setupById(store, store.current);
  if (!cur) return { lang: 'english', words: {}, chosen: false };
  const init = { lang: cur.state.lang, words: { ...cur.state.words }, chosen: !isUntouchedExample(store!) || cur.state.lang !== 'english' };
  writeDeviceLang(init);
  return init;
}
/** Settings with this device's game language in place of whatever a setup or link stored. */
/* ---------- characters per paste: one per device (it is the device that cuts a long paste), not per setup ---------- */
const LEN_KEY = 'ivsieve-max-len';
let sessionLen: number | null = null; // in case storage is unavailable
/** This device's paste limit: as set here; on first run, the setup open here (only ever raised on this device); else 5,000. */
function deviceLen(): number {
  if (sessionLen !== null) return sessionLen;
  try { const v = localStorage.getItem(LEN_KEY); if (v !== null) return clampLen(Number(v)); } catch { /* fall through */ }
  const cur = store && setupById(store, store.current);
  const len = cur ? clampLen(cur.state.maxLen) : ANDROID_SAFE;
  if (cur) writeDeviceLen(len);
  return len;
}
function writeDeviceLen(len: number) {
  try { localStorage.setItem(LEN_KEY, String(len)); sessionLen = null; } catch { sessionLen = len; }
}
const langKey = (d: Pick<State, 'lang' | 'words'>) => JSON.stringify([d.lang, Object.entries(d.words).sort()]);
/** The device's game language as this tab last read or wrote it: only a change made here since then is ever written. */
let langSeen = '';
const withDevice = (st: State): State => { const d = deviceLang(); langSeen = langKey(d); return { ...st, lang: d.lang, words: { ...d.words }, maxLen: deviceLen() }; };
/** A saved setup, as it opens on this device now. */
function opened(x: Setup): State {
  const st = withDevice(migrate(x.state));
  askFresh = st.fresh && !freshHolds(x.id); askWhy = 'earlier';
  return askFresh ? { ...st, fresh: false } : st;
}

function boot(): State {
  let linked: State | null = null;
  const trimmed: string[] = []; // what the link lost to the page's limits, listed with its other notes
  const tab = tabSetup();
  const h = new URLSearchParams(location.hash.slice(1)).get('s') ?? '';
  // This tab's own address, after a reload or when a phone brings the tab back: the setup itself, not a link to it.
  const own0 = tab && isTabAddress(h) ? store && setupById(store, tab) : null;
  const unused = !tab && isTabAddress(h); // the example, never changed here: nothing to come back to
  if (!own0 && !unused) try { if (h) linked = decodeState(h, trimmed); } catch { brokenLink = true; }
  const dev = deviceLang();
  langSeen = langKey(dev);
  // A player who already has a game language keeps it, and the note offers the link's; someone new starts with the link's.
  const mine = dev.chosen ? { lang: dev.lang, words: dev.words } : undefined;
  const note = (st: State): Adjusted => { const a = adjustForNewcomer(st, mine, undefined, deviceLen(), sharedPending ? undefined : /^en\b/i.test(navigator.language || 'en') ? 'english' : phoneLang(navigator.language)); a.changed.unshift(...trimmed); return a; };
  if (store && isUntouchedExample(store) && linked) {
    // Only the example was ever saved: nothing to protect, so the link takes that setup's place (no second setup).
    openId = store.setups[0].id;
    linkNote = note(linked);
    return linkNote.state;
  }
  if (!store) {
    if (!linked) { firstVisit = true; return withDevice(example()); }
    linkNote = note(linked);
    return linkNote.state;
  }
  const own = (tab && setupById(store, tab)) || setupById(store, store.current)!;
  openId = own.id;
  if (!linked) return opened(own);
  const match = matchSetup(store, linked, [tab, store.current]);
  if (match) { openId = match.id; return opened(match); }
  sharedPending = true;
  const mineOnce = addressOf(h);
  ownLink = setupById(store, mineOnce ?? '')?.name ?? '';
  goneLink = !!mineOnce && !ownLink;
  linkNote = note(linked);
  return linkNote.state;
}
let state = boot();
/** Settings as last saved, so only real changes are written (see save). */
let savedKey = canonical(state);
if (openId) setTabSetup(openId);
/** The setup on screen, if it is one: none while a link waits to be kept, or after another tab deleted it. */
const onScreen = () => (sharedPending || deletedName ? undefined : store && setupById(store, openId));

/** A link on screen that isn't a setup yet, by what it asks for: the same link again is the same one. */
const linkSlot = `link:${digest(savedKey)}`;
/** Where this device keeps what was done with the settings on screen (copied, or said about their catches): under their setup,
 * and until they are one, under a name of their own, never under the setup they are shown instead of. */
const slot = () => (sharedPending ? linkSlot : openId || 'new');
/** The settings on screen became a setup: what was kept about them goes along. */
function settle(from: string) { moveCopies(from, openId); carryFresh(from, openId, true); }

const speciesName = (id: string) => { const s = byId.get(id); return s && displayName(s); };
const englishName = (id: string) => byId.get(id)?.name;
const setupNames = () => store?.setups.map((x) => x.name) ?? [];
// Setups saved as "My setup" (before names followed the species) take their species' name, once.
if (store && store.setups.some((x) => x.name === 'My setup')) {
  let named = store;
  for (const x of store.setups) {
    if (x.name !== 'My setup') continue;
    const nm = followName(x, x.state, x.state, speciesName, named.setups.filter((y) => y.id !== x.id).map((y) => y.name));
    if (nm !== x.name) named = renameSetup(named, x.id, nm);
  }
  if (named !== store) { store = named; writeStore(store); }
}
/** The setup just copied from, named in Manage setups until another setup is opened. */
let copiedFrom = '', pendingCopy = '';

/** The open setup as last read or written here: what its saved settings were, and its count of changes (see reconcile). */
let seenKey = '', seenRev = 0;
const see = () => { const x = store && setupById(store, openId); if (x) { seenKey = canonical(x.state); seenRev = Math.max(seenRev, x.rev ?? 0); } };
const seeNew = () => { seenRev = 0; see(); };
seeNew();
/** The one way the saved setups change: from the list as it is now, so what other tabs saved meanwhile stays. */
function commit(change: (latest: Store) => Store): boolean {
  const latest = readStore() ?? store;
  if (!latest) return false;
  store = change(latest);
  const saved = writeStore(store);
  if (saved !== canStore) { canStore = saved; if (!saved) announce("This browser isn't saving your settings. Copy a link to this setup to keep it."); queueMicrotask(renderSetups); }
  return saved;
}
/** Saves the settings on screen in the open setup. False if the list is full, so they are only on screen (and the note says so). */
function persist(): boolean {
  const was = openId, from = slot();
  let full = false;
  commit((latest) => {
    const cur = setupById(latest, openId);
    if (cur) {
      // A name the page gave follows the species until the player renames it (so a copy doesn't stay "Medicham (2)").
      const name = followName(cur, cur.state, state, speciesName, latest.setups.filter((x) => x.id !== openId).map((x) => x.name), englishName);
      const next = updateSetup(latest, openId, state, seenRev);
      if (name === cur.name) return next;
      queueMicrotask(renderSetups);
      return renameSetup(next, openId, name);
    }
    if (!openId && isUntouchedExample(latest)) { openId = latest.setups[0].id; return updateSetup(latest, openId, state); } // another tab saved only the example meanwhile
    // Deleted in another tab while open here (or never saved): keep these settings as a setup rather than lose them.
    const name = deletedName || setupById(store ?? latest, openId)?.name || autoName(state, speciesName, latest.setups.map((x) => x.name));
    if (latest.setups.length >= MAX_SETUPS) { full = true; if (openId) deletedName = name; return latest; } // no room: stays on screen, unsaved, and never in another setup's place
    if (deletedName) { deletedName = ''; queueMicrotask(renderSetups); }
    const added = addSetup(latest, state, name);
    openId = added.id;
    return added.store;
  });
  if (full) { renderSetupBar(); return false; }
  if (!store) { // the first setup, named after its species, if it has one
    const first = fresh(state, followName({ name: 'My setup' }, state, state, speciesName, []));
    store = first; openId = first.current;
    commit((latest) => latest);
    queueMicrotask(renderSetups);
  }
  if (openId !== was) settle(from);
  setTabSetup(openId);
  see();
  return true;
}
/** What the strings can select, as a list that only grows when they can select more: each species and form, each protection that
 * is off. held: the terms typed under What to keep, which do the opposite. */
function letIn(): { days: number; all: Set<string>; held: string[] } {
  const kinds = state.targets.flatMap((t) => {
    const s = byId.get(t.species);
    return s ? coveredCells(storageForm(s), t.family) : [];
  });
  const off = [...state.guardsOff, ...OPTIONAL_GUARDS.map(([g]) => g).filter((g) => !state.guardsOn.includes(g)), ...(shadowsOf(state) === 'only' ? [] : ['not shadow'])];
  return { days: state.catchDays, all: new Set([...kinds, ...off]), held: extraTerms(state.extraGuards) };
}
/** The catches "never powered up" was said about. Other settings bring their own. */
let saidFor: { st: State; of: ReturnType<typeof letIn> } | null = null;
/** Said about what the strings can select now. Noted as soon as it is said, or settings that say it come on screen: by the next
 * save, a moment later, they may have been changed already. */
const noteSaid = () => { saidFor = { st: state, of: letIn() }; };
/** Whether the settings now take in catches it wasn't said about: more days, other species or forms, or ones that were protected. */
function freshWidened(): boolean {
  const now = letIn();
  if (!saidFor || saidFor.st !== state) noteSaid();
  const { days, all, held } = saidFor!.of;
  return now.days > days || [...now.all].some((x) => !all.has(x)) || held.some((t) => !now.held.includes(t));
}
/** "Never powered up" was said about other catches by now (an earlier batch, or fewer of them): no edit carries it on, it is asked again. */
function freshRunsOut(): boolean {
  const widened = state.fresh && freshWidened();
  if (!state.fresh || !(widened || !freshHolds(slot()))) return false;
  const edited = canonical(state) !== savedKey;
  state = { ...state, fresh: false }; saidFor = null;
  if (!edited) savedKey = canonical(state);
  askWhy = widened ? 'fewer' : 'earlier';
  return askFresh = true;
}
noteSaid();
/** The page opened on someone's settings, not on this device's own or the example. */
const byLink = !!linkNote && canonical(state) !== canonical(withDevice(example()));
// A link opened on a device with nothing to protect (nothing saved, or only the untouched example) is saved at once, so a reload keeps it.
if (linkNote && !sharedPending) persist();

/** Saves the settings on screen, if they changed since. With no room for them they still count as changed: the next save tries again. */
function saveSetup() {
  const key = canonical(state);
  if (key === savedKey) return;
  savedKey = key;
  if (!(sharedPending ? keepShared(true) : persist())) savedKey = '';
}
/** The part of the address after "#" as this page opened or last wrote it. */
let address = location.hash;
/** Another link is being opened over these settings: the page is about to load it, so its address stays. */
const linkOpening = () => location.hash !== address && LINK.test(location.hash);
/** An address that opens settings: one setup, or several to add. */
const LINK = /^#[szb]=/;
/** The page was opened with a link to several setups, not added or closed yet: its address stays, so a reload asks again. */
let adding = location.hash.startsWith('#b=');
function saveLang() {
  // The game language is the device's: a change to it here, or following someone's link as a newcomer, sets it. One made
  // in another tab since is left alone (this tab is about to follow it).
  const d = readDeviceLang(), here = langKey(state) !== langSeen;
  if (d ? here || !d.chosen : here || state.lang !== 'english' || linkNote) {
    const mine = here || !d ? { lang: state.lang, words: { ...state.words } } : { lang: d.lang, words: d.words };
    writeDeviceLang({ ...mine, chosen: true });
    langSeen = langKey(mine);
  }
}
const unsaved = () => canonical(state) !== savedKey || langKey(state) !== langSeen;
/** Saves a change now that would have been saved in a moment, before another setup opens or a phone drops the hidden page. */
function saveNow() { if (unsaved()) save(); }
/** The same as the page goes away. Too late to change its address, so a reload brings the old one: remembered as this setup's,
 * it opens the setup as saved here. */
function saveLeaving() {
  if (!unsaved()) return;
  freshRunsOut();
  const theirs = sharedPending; // someone's link: this tab's address until it is written again, but never one of the setup's own
  saveLang(); saveSetup();
  if (!linkOpening() && onScreen() && canStore) rememberAddress(new URLSearchParams(address.slice(1)).get('s') ?? '', theirs ? '' : openId);
}

/** The link to copy: the short form of the settings on screen, made ahead because Safari only lets a tap copy what is ready. */
let shortOf = '', shortForm = '';
function makeShort(s: string) {
  if (s === shortOf) return;
  shortOf = s; shortForm = '';
  shortLink(s).then((z) => { if (s === shortOf) shortForm = z; }, () => { /* a browser that can't compress copies the long one */ });
}
/** In the moment before the short form is ready, the long one, which opens just the same. */
function shareLink(): string {
  const s = encodeState(state);
  makeShort(s);
  return `${location.href.split(/[?#]/)[0]}#${shortForm ? `z=${shortForm}` : `s=${s}`}`;
}

/** Saves after every change. The address always holds the settings (a link that opens them too, longer than the one to share); the device keeps them once they change. */
function save() {
  freshRunsOut();
  if (linkOpening() || adding) { saveLang(); saveSetup(); return; }
  // The settings go after "#", which browsers never send to the server: private, and with no address length limit.
  const link = encodeState(state);
  makeShort(link);
  try { history.replaceState(null, '', `${location.pathname}#s=${link}`); } catch { /* sandboxed preview */ }
  address = location.hash;
  saveLang();
  saveSetup();
  // Only settings the device really has: after a failed save, a reload must read them from the address.
  if ((onScreen() || isExampleHere()) && canStore) rememberAddress(link, openId); else forgetAddress();
}

/** The example as a first visit shows it: not a setup, and not from a link. */
const isExampleHere = () => !openId && !sharedPending && !linkNote && !deletedName && canonical(state) === canonical(example());

/** Saves the shared settings on screen as a new setup (on Keep, or on the first edit). False if the list is full. */
function keepShared(auto = false): boolean {
  const base = readStore() ?? store, from = slot();
  if (base && base.setups.length >= MAX_SETUPS) { renderSetupBar(); return false; } // stays on screen, unsaved: the note says why
  const name = autoName(state, speciesName, base?.setups.map((x) => x.name) ?? [], 'Shared: ');
  store ??= fresh(state, name);
  if (base) commit((latest) => { const added = addSetup(latest, state, name); openId = added.id; return added.store; });
  else { openId = store.current; commit((latest) => latest); }
  sharedPending = false; ownLink = '';
  keptName = name;
  savedKey = canonical(state);
  settle(from);
  setTabSetup(openId);
  seeNew();
  renderSetupBar();
  renderOpts();
  if (!auto) announce(`Kept as a new setup, ${name}.`);
  return true;
}

/** Opens another setup. The screen updates right away; the strings follow after a short pause (arrow keys in the list switch on every press). */
function openSetup(id: string, quiet = false) {
  const st = store && setupById(store, id);
  if (!st) return;
  clearUndo();
  sharedPending = false; keptName = ''; ownLink = ''; linkNote = null; deletedName = ''; brokenLink = false;
  view = {}; drafts = {};
  copiedFrom = pendingCopy; pendingCopy = '';
  openId = id;
  const latest = readStore();
  const from = latest && setupById(latest, id) ? latest : store!; // the newest version of it, unless another tab just deleted it
  state = opened(setupById(from, id)!);
  noteSaid();
  savedKey = canonical(state);
  store = from;
  commit((now) => ({ ...(setupById(now, id) ? now : from), current: id }));
  seeNew();
  setTabSetup(id);
  firstVisit = false;
  draw();
  later();
  if (!quiet) announce(`Opened ${st.name}.`);
}

/** What a setup starts from here: the example, keeping what the player chose for new setups on this device. */
const anew = (): State => ({ ...example(), ...readStarts() });
function newSetup(copy: boolean) {
  saveNow();
  if (!store) persist(); // the settings so far become the first setup
  if (!store || store.setups.length >= MAX_SETUPS) return;
  // The first setup is still called "My setup" (from before names followed the species): name it first, so the two
  // are told apart by what they hold, not "My setup" and a copy named after the same species.
  const cur = onScreen();
  if (cur) { const nm = followName(cur, cur.state, cur.state, speciesName, setupNames().filter((x) => x !== cur.name), englishName); if (nm !== cur.name) commit((latest) => renameSetup(latest, openId, nm)); }
  const st: State = copy ? migrate(state) : { ...anew(), targets: [blankTarget()], ...myLang(), maxLen: state.maxLen }; // the game language describes the player, not the setup
  const name = copy ? autoName(st, speciesName, setupNames()) : uniqueName('New setup', setupNames());
  pendingCopy = copy ? onScreen()?.name ?? '' : '';
  let id = '';
  commit((latest) => { if (latest.setups.length >= MAX_SETUPS) return latest; const added = addSetup(latest, st, name); id = added.id; return added.store; });
  if (!id) return renderSetups(); // another tab filled the list meanwhile
  carryFresh(slot(), id); // said once, about these catches: a copy doesn't make it last longer
  openSetup(id, true);
  const manage = document.getElementById('setup-manage') as HTMLDetailsElement | null;
  if (manage) manage.open = true;
  const nameBox = document.getElementById('setup-name') as HTMLInputElement | null;
  nameBox?.focus(); nameBox?.select();
  announce(`${copy ? 'Saved as' : 'Started'} a new setup, ${setupById(store, id)?.name ?? name}. Type a name to rename it.`);
}

let renameTimer = 0;
function flushRename(leaving = false) {
  clearTimeout(renameTimer);
  const box = document.getElementById('setup-name') as HTMLInputElement | null;
  if (!box || !store || box.dataset.id !== openId || !onScreen()) return;
  const latest = readStore();
  if (!latest || !setupById(latest, openId)) return;
  const given = cleanName(box.value);
  if (given ? given === setupById(latest, openId)!.name : !leaving) return;
  // Clearing the box and leaving it names the setup after its species again (and it follows the species from then on).
  const next = renameSetup(latest, openId, given || autoName(state, speciesName, []), !!given);
  commit(() => next);
  see();
  const name = setupById(store, openId)!.name, typed = cleanName(box.value) || name;
  // Two setups can't share a name: say what this one is saved as, and show it once the player leaves the box.
  let note = document.getElementById('name-taken');
  if (!note) { note = document.createElement('p'); note.id = 'name-taken'; note.className = 'hint'; note.setAttribute('role', 'status'); box.closest('label')!.after(note); }
  note.textContent = name.toLowerCase() === typed.toLowerCase() ? '' : `Another setup has that name, so this one is “${name}”.`;
  note.hidden = !note.textContent;
  if (leaving) box.value = name;
  renderSetups();
}

/** Adds setups from a link beside the ones here, and opens the first. lang: the link's game language, if the player took it. */
function addSent(list: Incoming[], lang: Pick<State, 'lang' | 'words'> | null) {
  flushRename(); saveNow();
  const before = readStore() ?? store, was = openId, langBefore = lang ? { ...deviceLang() } : null;
  const other = !!lang && lang.lang !== state.lang;
  if (other) { leavingLang(); langNote = ''; namesWait = false; }
  if (lang) { setWords(lang.lang, lang.words); saveLang(); }
  let added: Setup[] = [];
  // In a language just switched to, whose names aren't here yet, species have their English names until they are.
  const add = (now: Store | null) => { const r = addSetups(now, list, other ? englishName : speciesName); added = r.added; return r.store; };
  if (before) commit((now) => add(now)!); else { store = add(null); commit((now) => now); }
  if (!added.length) { refresh(true); return tell(`Nothing was added: you have ${MAX_SETUPS} setups, the most this page keeps.`); }
  // Settings on screen that aren't saved as a setup stay there: opening another would lose them.
  const stays = sharedPending || !!deletedName;
  if (stays) { renderSetups(); refresh(true); } else openSetup(added[0].id, true);
  const left = list.length - added.length;
  showUndo(`Added ${added.length === 1 ? `“${added[0].name}”` : `${added.length} setups`}${left ? `; ${left} didn't fit` : ''}.${stays ? ' Keep or leave the settings on screen to get to your setups.' : added.length > 1 ? ' Switch between them in the Setup list at the top.' : ''}${canStore ? '' : " This browser isn't saving them."}`, { kind: 'added', setups: added, before, open: was, lang: langBefore });
}

function deleteOpenSetup() {
  if (!store) return;
  const r = deleteSetup(readStore() ?? store, openId);
  if (!r) return;
  commit(() => r.store);
  openSetup(r.store.current, true);
  showUndo(`Deleted ${r.removed.name}.`, { kind: 'delete', removed: r.removed, index: r.index });
}

/** Marks a field as unreadable (with a short note under it, where there's room) or clears it. Returns whether it's marked. */
function markField(el: HTMLInputElement, problem: string | null): boolean {
  el.setAttribute('aria-invalid', problem ? 'true' : 'false');
  const label = el.closest('label');
  let note = label?.querySelector<HTMLElement>('.field-err') ?? null;
  if (problem && label && !note) { note = document.createElement('span'); note.className = 'field-err'; label.append(note); }
  if (note) { note.textContent = problem ?? ''; note.hidden = !problem; }
  const grid = el.closest('.grid');
  grid?.classList.toggle('noted', !!grid.querySelector('.field-err:not([hidden])')); // the row's boxes line up from the top while a message is under one
  return !!problem;
}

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

/** Running from a home screen icon, without an address bar to paste a link into. */
function installed(): boolean {
  try { return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; }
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

function replaceAsk(): string {
  const c = linkNote!.lang!, lost = fixesLost();
  return `<div class="replace-ask" role="group" aria-label="Replace your word fixes?"><p class="warn">This replaces your own word ${lost.length === 1 ? 'fix' : 'fixes'} for ${esc(langName(c.link.lang))}:</p>
    <ul class="tight">${lost.map(([w, mine, theirs]) => `<li>${esc(meaningOf(w))}: yours <code translate="no">${esc(mine)}</code>, the link's <code translate="no">${esc(theirs)}</code></li>`).join('')}</ul>
    <p class="hint">You can switch back, or go back to your settings, until you leave this note. Then yours can't be brought back.</p>
    <div class="row"><button type="button" id="link-replace-yes" class="ghost">Replace my fixes</button><button type="button" id="link-replace-no" class="ghost">Keep mine</button></div></div>`;
}

/** Back to the player's own game language and fixes, if they had switched to a link's (and its saved fixes back). */
function restoreOwnLang() {
  const c = linkNote?.lang;
  if (!c || c.using !== 'link') return;
  if (c.link.lang !== c.own.lang) leavingLang(); // the setups were named again in the link's language
  const d = readDeviceLang();
  const fixes = { ...(d?.fixes ?? {}), ...(c.link.lang !== c.own.lang && fixesBefore ? { [c.link.lang]: fixesBefore } : {}) };
  writeDeviceLang({ lang: c.own.lang, words: { ...c.own.words }, chosen: true, fixes });
  c.using = 'own'; fixesBefore = null;
}

/** The game language was chosen elsewhere (in the picker, or in another tab) since the note about a link's was drawn: the note
 * is about the language in use now, which is the player's own. */
function followChoice() {
  const c = linkNote?.lang;
  if (!c || langKey(state) === langKey(c.using === 'link' ? c.link : c.own)) return;
  if (c.using === 'link' && state.lang === c.link.lang) return; // its language still, with a word fixed since: "Switch back" stays
  const now = { lang: state.lang, words: { ...state.words } };
  if (c.using === 'link' && fixesBefore && c.link.lang !== c.own.lang) {
    writeDeviceLang({ ...now, chosen: true, fixes: { [c.link.lang]: fixesBefore } });
    langSeen = langKey(state);
  }
  fixesBefore = null; confirmReplace = false;
  c.own = now; c.using = 'own'; c.guess = false;
  if (langKey(c.link) === langKey(now)) linkNote!.lang = undefined; // the same as the link's: nothing to choose
}

/** The player's own word fixes that switching to a link's words would replace, as [word, theirs, the link's]. */
function fixesLost(): [string, string, string][] {
  const c = linkNote?.lang;
  if (!c || c.using === 'link') return [];
  const mine = c.link.lang === c.own.lang ? c.own.words : readDeviceLang()?.fixes?.[c.link.lang] ?? {};
  const base = LANGUAGES[c.link.lang]?.terms ?? {};
  return Object.entries(mine).filter(([w, v]) => v !== base[w] && (c.link.words[w] ?? base[w]) !== v).map(([w, v]) => [w, v, c.link.words[w] ?? base[w] ?? '']);
}

/** Save, share and reset: in one place at the top of the page, folded. */
function setupActionsHtml(): string {
  const full = (store?.setups.length ?? 0) >= MAX_SETUPS, several = (store?.setups.length ?? 0) > 1;
  const own = readStarts();
  const cur = onScreen(); // never a setup other than the one on screen (a link waiting to be kept isn't one yet)
  return `<div class="setup-actions">
    <div><button type="button" id="setup-save" class="ghost"${full ? ' disabled' : ''}>Copy to a new setup</button>
      <p class="hint">${full ? `You have ${MAX_SETUPS} setups. Delete one to add another.` : `You switch to the copy${cur ? `; “<span id="stays-name">${esc(cur.name)}</span>” stays as it is` : ''}.${several ? '' : ' Keep several, for example one per event or cup, and switch between them here. Leagues you play with the same species belong in one setup: its strings would transfer the keepers of any league it doesn\'t list.'}`}</p></div>
    <div><button type="button" id="setup-new" class="ghost"${full ? ' disabled' : ''}>Start a blank setup</button>${own ? `
      <p class="hint">Blank and reset setups start with your own choices (${esc(describeStarts(own))}).</p>` : ''}</div>
    <div><button type="button" id="share" class="ghost">Copy a link to this setup</button>
      <p class="hint">To share it, or as a backup. It holds the species, options and game language, but not the setup's name, your word checks or the paste length.</p>
      <details class="link-about"><summary>What someone sees when they open it</summary>
        <p class="hint">Someone new gets it as their setup, with your game language. Anyone else sees it unsaved, in their own language, and it becomes a new setup when they keep or change it. "Never powered up" is turned off, and any protection or word the link changes is listed. Strings in another language appear only after that device checks their words.</p></details></div>
    ${several ? `<div><button type="button" id="bulk-copy" class="ghost">Copy several setups</button>
      <p class="hint">In one link, with their names: to move them to another device, back them up, or post them.</p></div>` : ''}
    <div><button type="button" id="reset" class="ghost">Reset this setup to ${own ? 'your own choices' : 'defaults'}</button></div>
  </div>`;
}

/** Species from a link that aren't in the data here, while their cards are still on the list. */
function unknownSpecies(): string[] {
  const k = state.targets.filter((t) => t.species && !byId.has(t.species)).length;
  return k ? [`${k === 1 ? 'One species in this link isn\'t' : `${k} species in this link aren't`} in our data, so ${k === 1 ? 'its card is' : 'their cards are'} blank. Ask whoever shared it which ${k === 1 ? 'one it is' : 'ones they are'}.`] : [];
}

/** Everything about setups, and what Options and the strings say of them (one may take another's keepers). */
function renderSetups() { renderSetupBar(); renderOpts(); if (shown && upToDate()) show(shown); }
/** The setups line (a picker with 2 or more), and the note about a shared link. */
function renderSetupBar() {
  const bar = $('#setup-bar');
  const count = store?.setups.length ?? 0;
  const full = count >= MAX_SETUPS;
  let note = '';
  // Settings on screen that aren't a setup, and no room for one: a link keeps them, with their changes, while the player makes some.
  const noRoom = ` You have ${MAX_SETUPS} setups, the most this page keeps. To save this one too, copy a link to it, delete a setup you don't need, then open the link.`;
  const copyLink = '<button type="button" id="share-full" class="ghost">Copy a link to it</button>';
  const choice = linkNote?.lang;
  const usingLink = choice?.using === 'link';
  const fixesOnly = choice && choice.link.lang === choice.own.lang;
  const linkDefaults = !!choice && !Object.entries(choice.link.words).some(([w, v]) => v !== LANGUAGES[choice.link.lang]?.terms[w]);
  const langAsk = choice ? `<div class="link-lang"><p>${usingLink
      ? `${fixesOnly ? (linkDefaults ? 'Using the default words, for every setup on this device.' : "Using this link's word fixes, for every setup on this device.") : `Your game language is now ${esc(langName(choice.link.lang))}, for every setup on this device.`} ${esc(langLine(choice.link))}`
      : fixesOnly ? (linkDefaults ? `This link uses the default words for ${esc(langName(choice.link.lang))}. You're still using your own word fixes.` : `This link ${esc(wordDiff(choice.link, choice.own))}.`)
      : `This link is set up for ${esc(langName(choice.link.lang))}. You're still using your game language, ${esc(langName(choice.own.lang))}.`}</p>
      ${confirmReplace && !usingLink ? replaceAsk() : `<button type="button" id="link-lang" class="ghost">${usingLink ? (fixesOnly ? 'Use my word fixes again' : `${choice.guess ? 'My game is in' : 'Switch back to'} ${esc(langName(choice.own.lang))}`) : (fixesOnly ? (linkDefaults ? 'Use the default words' : "Use this link's word fixes") : `Switch my game language to ${esc(langName(choice.link.lang))}`)}</button>`}
      ${usingLink || fixesOnly ? '' : '<p class="meta">This changes it for every setup on this device.</p>'}</div>` : '';
  const items = linkNote ? [...unknownSpecies(), ...noteLines(linkNote, state)] : [];
  const about = items.length || langAsk
    ? `${items.length ? `<p>Check before you transfer:</p><ul class="tight">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${langAsk}` : '';
  if (sharedPending) {
    note = `<div class="shared-note" role="region" aria-label="Settings from a link"><p>${ownLink ? `<b>This address has earlier settings of your setup “${esc(ownLink)}”.</b> The setup itself is unchanged.` : goneLink ? '<b>This address has the settings of a setup you deleted.</b> Your saved settings are unchanged.' : '<b>You opened settings from a link.</b> Your saved settings are unchanged.'}${full ? noRoom : ' Changing anything saves these as a new setup.'}</p>${about}
      <div class="row">${full ? copyLink : '<button type="button" id="shared-keep" class="ghost">Keep as a new setup</button>'}<button type="button" id="shared-back" class="ghost">Back to my settings</button></div></div>`;
  } else if (about && !keptName) {
    note = `<div class="shared-note" role="region" aria-label="Settings from a link"><p><b>You opened settings from a link.</b></p>${about}
      <div class="row"><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (linkNote && !keptName && byLink) {
    note = `<div class="shared-note" role="region" aria-label="Settings from a link"><p>Opened from a shared link, and saved on this device.</p>
      <div class="row"><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (deletedName) {
    note = `<div class="shared-note" role="region" aria-label="Deleted setup"><p><b>“${esc(deletedName)}” was deleted in another tab.</b> Its settings are still here${full ? `, but not saved.${noRoom}` : '; any change saves them again.'}</p>
      <div class="row">${full ? copyLink : '<button type="button" id="deleted-keep" class="ghost">Keep it</button>'}${store?.setups.length ? `<button type="button" id="deleted-open" class="ghost">Open “${esc(setupById(store, store.current)?.name ?? '')}”</button>` : ''}</div></div>`;
  } else if (brokenLink) {
    note = `<div class="shared-note" role="region" aria-label="Link not read"><p><b>This link couldn't be read.</b> It may have been cut off when it was copied. Showing your own settings instead.</p>
      <div class="row"><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (keptName) {
    note = `<div class="shared-note" role="region" aria-label="Shared settings"><p>Saved as a new setup, <b>${esc(keptName)}</b>. Your other setups are unchanged.</p>
      <div class="row"><button type="button" id="shared-rename" class="ghost">Rename</button><button type="button" id="shared-close" class="ghost">Close</button></div></div>`;
  }
  const current = store && setupById(store, openId);
  const cur = !sharedPending && current ? current : null, several = count > 1;
  const nameHtml = cur ? `<label>Name<input id="setup-name" data-id="${esc(openId)}" value="${esc(cur.name)}" maxlength="${MAX_NAME}" autocomplete="off" spellcheck="false"></label>
      <p class="hint">${copiedFrom ? `A copy of “${esc(copiedFrom)}”: change anything here, and that one stays as it was. ` : ''}Named after its species until you type a name; clear it to go back.</p>` : '';
  const picker = `${cur && several ? `<div class="setup-pick"><label for="setup-pick">Setup</label><select id="setup-pick">${store!.setups.map((x) => `<option value="${esc(x.id)}"${x.id === openId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
    <details id="setup-manage"><summary>${several ? 'Manage or share setups' : 'Save or share this setup'}</summary>
      ${nameHtml}
      ${setupActionsHtml()}
      ${cur && several ? `<div class="row"><button type="button" id="setup-delete" class="ghost">Delete "${esc(cur.name)}"</button></div>` : ''}
      <details class="open-link"><summary>Add setups from a link</summary>
        <p class="hint">Paste a link to one setup or several, or the whole message it came in.${installed() ? " Opened from a home screen icon, this app can't open links itself." : ''}</p>
        <div class="row"><textarea id="link-in" rows="2" placeholder="https://…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Link to one setup or several"></textarea><button type="button" id="link-open" class="ghost">Open</button></div>
        <p class="warn" id="link-err" hidden>That isn't a link to an IV Sieve setup. Copy the whole link and try again.</p>
      </details>
      <p class="meta">Setups are saved in this browser on this device only. A link keeps a backup.</p>
    </details>
    ${canStore ? '' : '<p class="warn">This browser isn\'t saving settings (private browsing, or storage is blocked). Copy a link to this setup to keep it.</p>'}`;
  keepingFocus(() => { paint(bar, note + picker); bar.hidden = false; });
}


/** Make a change that's easy to regret (reset, removals), and offer Undo in a small note at the bottom for a few seconds. */
const UNDO_MS = 10_000;
let undoTimer = 0;
type Undo = { kind: 'state'; back: () => State; ask: boolean; view: object; open: boolean[] } | { kind: 'delete'; removed: Setup; index: number } | { kind: 'told' }
  | { kind: 'added'; setups: Setup[]; before: Store | null; open: string; lang: DeviceLang | null };
/** What Undo puts back: the open setup's settings, or a deleted setup; or only something said there. Cleared by the next change. */
let undoState: Undo | null = null;
/** The settings Undo was offered on: other settings end it. */
let undoKey = '';
/** What Undo was offered with. */
let undoSaid = '';
/** Shown in the same note, to copy by hand: made from the settings, so it goes when they change. Undo stays beside it. */
let toCopy = '';
function withUndo(message: string, change: () => void) {
  freshRunsOut(); // a change from a moment ago may have ended it: Undo must not bring it back
  const back = snapshot(state), ask = askFresh;
  const open = state.targets.map(isOpen);
  change();
  refresh(true);
  showUndo(message, { kind: 'state', back, ask, view, open });
}
function showUndo(message: string, undo: Undo) {
  undoState = undo; undoKey = JSON.stringify(state); undoSaid = message; toCopy = '';
  const toast = document.getElementById('toast')!;
  toast.querySelector('span')!.textContent = message;
  $('#undo').hidden = false; $('#undo-rename').hidden = true; $('#toast-text').hidden = true;
  toast.hidden = false;
  (document.getElementById('undo') as HTMLButtonElement).focus();
  announce(`${message} Undo is available for 10 seconds.`);
  startUndoTimer();
}
/** Says something in the same small note, for what has no place of its own on the page. text: something to copy by hand, which
 * stays until it is closed or no longer true. */
function tell(message: string, text = '') {
  const undo = text && undoState && undoState.kind !== 'told' ? undoState : null;
  undoState = undo ?? { kind: 'told' }; undoKey = JSON.stringify(state); toCopy = text;
  if (undo) message = `${message.replace(/:$/, '.')} Undo still takes back your last change.`;
  const toast = $('#toast'), box = $<HTMLTextAreaElement>('#toast-text');
  toast.querySelector('span')!.textContent = message;
  $('#undo').hidden = !undo; $('#undo-rename').hidden = true;
  box.value = text; box.hidden = !text;
  toast.hidden = false;
  if (text) { box.focus({ preventScroll: true }); box.select(); }
  announce(message);
  startUndoTimer();
}
/** The settings changed under a text to copy, in another tab for example: it goes. A setup deleted here can still come back. */
function dropStaleText() {
  if (!toCopy || undoKey === JSON.stringify(state)) return;
  if (undoState?.kind !== 'delete') return clearUndo();
  toCopy = ''; $('#toast-text').hidden = true;
  $('#toast span').textContent = undoSaid;
  startUndoTimer();
}
function startUndoTimer() {
  clearTimeout(undoTimer);
  if (toCopy) return;
  undoTimer = window.setTimeout(clearUndo, UNDO_MS);
}
function applyUndo() {
  const u = undoState;
  clearUndo();
  if (!u || u.kind === 'told') return;
  // The game language and paste limit are the device's, and may have been changed in another tab since: those stay.
  // Say so when there's nothing to put back, rather than "Undone." over a change that stayed.
  if (u.kind === 'state') {
    if (u.view !== view) return tell("Can't undo: other settings are open now.");
    state = { ...u.back(), ...myLang(), maxLen: deviceLen() }; noteSaid(); askFresh = u.ask; state.targets.forEach((t, i) => cardOpen.set(t, u.open[i] ?? false)); drafts = {}; refresh(true);
  } else if (u.kind === 'added') {
    if (u.lang) { if (u.lang.lang !== state.lang) leavingLang(); writeDeviceLang(u.lang, true); setWords(u.lang.lang, u.lang.words); langSeen = langKey(u.lang); }
    commit((now) => removeAdded(now, u.setups, u.before));
    if (sharedPending || deletedName) { renderSetups(); refresh(true); } else openSetup(setupById(store!, u.open) ? u.open : store!.current, true);
  } else {
    const back = store && restoreSetup(readStore() ?? store, u.removed, u.index);
    if (!back || !setupById(back, u.removed.id)) return tell(`Can't undo: there's no room to bring back ${u.removed.name}.`);
    commit(() => back); openSetup(u.removed.id, true);
  }
  announce('Undone.');
}
function clearUndo() {
  clearTimeout(undoTimer);
  undoState = null; toCopy = '';
  const toast = document.getElementById('toast');
  if (!toast || toast.hidden) return;
  const hadFocus = toast.contains(document.activeElement);
  toast.hidden = true;
  if (hadFocus) $('#app').focus({ preventScroll: true });
}

const opt = (v: string, label: string, cur: string) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
const check = (attrs: string, on: boolean, label: string, extra = '') => `<label class="check${extra.includes('disabled') ? ' off' : ''}"><input type="checkbox" ${attrs}${on ? ' checked' : ''}${extra}> <span>${label}</span></label>`;

/** How high a spread's levels go: "up to level 51 with best buddy", or "up to level 50, no best buddy". */
const levelReach = (r: Rule) => (r.bestBuddy ? `up to level ${r.maxLevel + 1} with best buddy` : `up to level ${r.maxLevel}, no best buddy`);
/** Spreads whose "More options" the player opened (or that opened for a field that can't be read). */
const moreOpen = new WeakSet<Rule>();
/** The least CP and Attack a spread asks for: "min CP 1490". */
const minimums = (r: Rule) => [...(minCp(r) ? [`min CP ${r.cpMin.trim()}`] : []), ...(r.mode === 'top' && r.topAtkMin.trim() ? [`min Attack ${r.topAtkMin.trim()}`] : [])];
/** What "More options" holds, said while it's closed: "More options: level 50, best buddy, min CP 1,490". */
function moreLabel(r: Rule): string {
  return `More options: ${[levelReach(r), ...minimums(r)].join(', ')}`;
}
function ruleHtml(rules: Rule[], ti: number, ri: number): string {
  const r = rules[ri];
  const name = spreadName(rules, ri);
  const k = (name: string) => `data-t="${ti}" data-r="${ri}" data-k="${name}"`;
  const statRow = (label: string, a: string, b: string | null, mode: string) => `<span>${label}</span>
    <input inputmode="${mode}" ${k(a)} value="${esc((r as unknown as Record<string, string>)[a])}" aria-label="${label} at least">
    ${b ? `<input inputmode="${mode}" ${k(b)} value="${esc((r as unknown as Record<string, string>)[b])}" aria-label="${label} at most">` : '<span></span>'}`;
  return `<div class="rule" data-key="${keyOf(r)}" role="group" aria-label="${inLeague(name)}">
    <p class="rhead">${inLeague(name)}</p>
    <div class="grid">
      <label>Keep<select ${k('mode')}>${opt('top', 'The best IVs', r.mode)}${opt('stats', 'Custom stat limits', r.mode)}</select></label>
      ${r.mode === 'top' ? `
      <label>Ranked by<select ${k('rankBy')}>${opt('product', 'Stat product', r.rankBy)}${opt('bulk', 'Bulk (Def × HP)', r.rankBy)}</select></label>
      <label>How many<input inputmode="numeric" ${k('topN')} value="${esc(r.topN)}"></label>` : ''}
    </div>
    <details class="more" data-more="${ti}-${ri}"${moreOpen.has(r) ? ' open' : ''}><summary>${esc(moreLabel(r))}</summary>
    <div class="grid">
      ${r.mode === 'top' ? `<label>Min Attack (optional)<input inputmode="decimal" ${k('topAtkMin')} value="${esc(r.topAtkMin)}" placeholder="e.g. a breakpoint" aria-describedby="atk-help-${ti}-${ri}"></label>` : ''}
      ${r.league !== 'master' ? `<label>Min CP (optional)<input inputmode="numeric" ${k('cpMin')} value="${esc(r.cpMin)}" placeholder="e.g. ${CAPS[r.league]! - 10}"></label>` : ''}
      <label>Max level<select ${k('maxLevel')}>${opt('50', '50', String(r.maxLevel))}${opt('40', '40', String(r.maxLevel))}</select></label>
    </div>
    ${r.mode === 'top' ? `<p class="meta" id="atk-help-${ti}-${ri}">With a Min Attack, only IVs are counted that reach that Attack at the best level under the cap: for example, the bulkiest that hit a breakpoint.</p>` : ''}
    ${check(k('bestBuddy'), r.bestBuddy, `Also keep the best as a Best Buddy (up to level ${esc(String(r.maxLevel + 1))})`)}
    <div class="row"><button type="button" class="ghost" data-duprule="${ti}-${ri}"${rules.length < MAX_RULES ? '' : ' disabled'}>Add a second ${inLeague(SHORT[r.league])} rule</button></div>
    </details>
    ${r.mode === 'stats' ? `<fieldset><legend>Stats at the best level under the cap (blank = no limit)</legend>
      <div class="stats">
        <span></span><span class="hint">At least</span><span class="hint">At most</span>
        ${statRow('Attack', 'atkMin', 'atkMax', 'decimal')}${statRow('Defense', 'defMin', 'defMax', 'decimal')}
        ${statRow('HP', 'hpMin', 'hpMax', 'numeric')}${statRow('Stat product', 'productMin', null, 'decimal')}${statRow('Bulk product', 'bulkMin', null, 'decimal')}
      </div></fieldset><p class="hint" data-range="${ti}-${ri}"></p>` : ''}
    ${rules.length > 1 ? `<div class="row"><button type="button" class="ghost" data-delrule="${ti}-${ri}" aria-label="Remove ${inLeague(name)}">Remove</button></div>` : ''}
  </div>`;
}

/* ---------- the note under the species box ---------- */
/**
 * What is said there is worked out each time the cards are drawn, from the settings as they are then: a note that names the species
 * in use, or counts the others, can't outlive what it says. A card's note goes when its species is picked. Drawn apart from the
 * cards, so that saying something while a name is typed doesn't work out every card again.
 */
interface Note { text: (t: Target, i: number) => string; warn?: boolean }
const notes = new WeakMap<Target, Note>();
function drawNote(t: Target, i: number) {
  const p = $(`#shint-${i}`), note = notes.get(t);
  if (!p) return; // its card isn't drawn yet
  paint(p, note?.text(t, i) ?? '');
  p.classList.toggle('warn', !!note?.warn);
}
function setNote(t: Target | undefined, text?: string | Note['text'], warn = false) {
  if (!t) return;
  if (text) notes.set(t, { text: typeof text === 'string' ? () => text : text, warn }); else notes.delete(t);
  drawNote(t, state.targets.indexOf(t));
}
const nameNow = (t: Target) => { const s = byId.get(t.species); return s ? esc(displayName(s)) : ''; };

/* ---------- collapsed cards ---------- */
/** Cards the player opened or closed. Not saved: with 2 or more cards, each starts closed, as a one-line summary. */
const cardOpen = new WeakMap<Target, boolean>();
/** A name for a card or spread that stays with it when others are added or removed before it (see paint). */
const keys = new WeakMap<object, number>();
let lastKey = 0;
const keyOf = (x: object) => { let k = keys.get(x); if (!k) keys.set(x, k = ++lastKey); return k; };
/** A lone card, or one with no species yet, is always open. */
const isOpen = (t: Target) => state.targets.length < 2 || !t.species || (cardOpen.get(t) ?? false);
/** Keep every card as it shows now, before a change to the list that would apply the defaults again. */
const pinCards = () => state.targets.forEach((t) => cardOpen.set(t, isOpen(t)));
/** A spread in a few words, with every setting that differs from a new spread's: "Ultra: top 50 by bulk, level 40". */
function spreadSummary(r: Rule): string {
  const parts = [r.mode === 'top' ? `top ${r.topN.trim() || '?'}${r.rankBy === 'bulk' ? ' by bulk' : ''}` : 'stat limits'];
  if (r.maxLevel !== 50 || !r.bestBuddy) parts.push(levelReach(r));
  return `${SHORT[r.league]}: ${[...parts, ...minimums(r)].join(', ')}`;
}
function cardSummary(t: Target, keepers?: number, left?: number | null): string {
  return [t.rules.map(spreadSummary).join(' · '), [keepers === undefined ? '' : `${n(keepers)} keeper IVs`, left === undefined || left === null ? '' : `${(left * 100).toFixed(0)}% left to check`, t.family ? '' : 'earlier evolutions not covered'].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
}
/** Show a card open or closed. */
function showCard(i: number, open: boolean) {
  const t = state.targets[i];
  if (!t) return;
  cardOpen.set(t, open);
  renderTargets();
}

/** Which leagues a card keeps the best for: what decides most about what the strings take, so it comes first. */
function leaguesHtml(t: Target, i: number): string {
  const full = t.rules.length >= MAX_RULES, on = new Set(t.rules.map((r) => r.league));
  return `<div class="leagues" role="group" aria-label="Leagues to keep the best for"><p>Keep the best for</p><div class="row">${LEAGUES.map((l) =>
    `<button type="button" class="small" data-addrule="${i}" data-league="${l}" aria-pressed="${on.has(l)}"${on.has(l) ? (on.size < 2 ? ' disabled' : '') : full ? ' disabled' : ''}>${inLeague(SHORT[l])}</button>`).join('')}</div>
    ${full ? `<p class="hint">${MAX_RULES} league rules is the most one species holds.</p>` : on.size < 2 ? '<p class="hint">Tap every league you play: the best for any other one can be transferred.</p>' : ''}</div>`;
}
/** The switch for a league on a card. Turning one off lets its keepers go, so that comes with Undo. */
function toggleLeague(i: number, l: League) {
  const t = state.targets[i], here = t.rules.filter((r) => r.league === l).length;
  if (!here) { if (t.rules.length < MAX_RULES) { addLeague(t, l); refresh(true); } return; }
  if (here < t.rules.length) withUndo(`${inLeague(SHORT[l])} is off, so its best are no longer kept.`, () => dropRules(t, (r) => r.league === l));
}

function renderTargets(fresh = false) {
  paint($('#targets'), state.targets.map((t, i) => {
    const s = byId.get(t.species);
    if (!t.species) cardOpen.set(t, true); // stays open once a species is picked in it
    const open = isOpen(t), many = state.targets.length > 1;
    const part = `data-part="${i}"${open ? '' : ' hidden'}`;
    const title = s ? esc(bothNames(s)) : 'Choose a species';
    const evo = evoHtml(i), fam = famText(i);
    const bare = (html: string) => (html.includes('<button') ? '' : ' bare'); // a closed card keeps only the notes with something to add
    const twin = s ? state.targets.findIndex((x, k) => k !== i && x.species === s.id) : -1; // allowed (spreads can differ), but said
    return `<div class="card${open ? '' : ' closed'}" data-key="${keyOf(t)}" data-i="${i}">
      <header><h3>${many ? `<button type="button" class="card-toggle" id="card-h-${i}" data-toggle="${i}" aria-expanded="${open}" aria-controls="card-b-${i}">${title}</button>` : `<span id="card-h-${i}" tabindex="-1">${title}</span>`}</h3></header>
      ${t.species && !s ? '<p class="warn">This species isn\'t in our data, so nothing is sorted. Pick another, or remove the card.</p>' : ''}
      <p class="card-sum" data-csum="${i}"${open ? ' hidden' : ''}>${esc(cardSummary(t))}</p>
      <div id="card-b-${i}" ${part}>
      <div class="combo">
        <label for="sp-${i}">Species you're sorting for (its evolved form)</label>
        <input id="sp-${i}" role="combobox" aria-expanded="false" aria-controls="sl-${i}" aria-autocomplete="list" data-t="${i}" data-k="speciesName" value="${s ? esc(displayName(s)) : ''}" placeholder="Type a name, e.g. Medicham" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="shint-${i} evo-${i}">
        <ul class="suggest" id="sl-${i}" role="listbox" aria-label="Matching species" hidden></ul>
      </div>
      <p class="hint" data-key="note" data-shint id="shint-${i}"></p>
      ${shadowHint(t, i)}
      ${twin >= 0 ? `<p class="hint twin">${esc(displayName(s!))} is already on your list. <button type="button" class="ghost small" data-goto="${twin}">Go to it</button></p>` : ''}
      </div>
      <div class="hint evo${bare(evo)}" data-key="evo" data-evo="${i}" id="evo-${i}">${evo}</div>
      <div ${part}>
      ${firstVisit && i === 0 ? `<p class="example-note" role="note">This is an example to start from. Type the species you're sorting above. <button type="button" class="ghost small" id="dismiss-example">Got it</button></p>` : ''}
      ${leaguesHtml(t, i)}
      ${s && coveredLine(s.mega ? byId.get(s.mega) ?? s : s).length === 1 ? '' : check(`data-t="${i}" data-k="family"`, t.family, 'Also cover its earlier evolutions')}
      </div>
      <div class="hint fam${fam.includes('class="evo-adds"') ? '' : ' bare'}" data-key="fam" data-fam="${i}">${fam}</div>
      <div ${part}>
      ${t.rules.map((_, ri) => ruleHtml(t.rules, i, ri)).join('')}
      <details><summary data-ksum="${i}">Keeper IVs</summary><div data-klist="${i}"></div></details>
      <details class="ivcheck"><summary>Check one ${s ? esc(prose(s.mega ? byId.get(s.mega) ?? s : s)) : 'Pokémon'}'s IVs</summary>
        <div class="ivrow">${['Attack', 'Defense', 'HP'].map((x, j) => `<label>${x}<input inputmode="numeric" maxlength="2" data-iv="${i}-${j}" placeholder="0-15"></label>`).join('')}</div>
        <p class="hint" data-ivout="${i}" aria-live="polite">Enter three IVs from 0 to 15.</p>
      </details>
      </div>
      ${many ? `<div class="row end" ${part}><button type="button" class="ghost" data-del="${i}" aria-label="Remove this species${s ? `: ${esc(displayName(s))}` : ''}">Remove this species</button></div>` : ''}
    </div>`;
  }), fresh);
  state.targets.forEach(drawNote);
  $('#list-top').hidden = state.targets.length < 2;
  $<HTMLButtonElement>('#add-top').disabled = !room();
  // The list's own add button sits outside the cards: off, with the reason, once the list is full.
  $<HTMLButtonElement>('#add').disabled = !room();
  $('#add-full').hidden = room() > 0;
}

/** Names of the earlier evolutions a string covers, one per Pokedex number. */
function lineNames(s: SpeciesRow): { earlier: string[] } {
  const terms = formTerms(s, lineDex(s));
  const nameOf = (dex: number) => {
    // Only the forms its terms let through: Galarian Linoone for Obstagoon, Super Size Pumpkaboo for Super Size Gourgeist.
    const rows = SPECIES.filter((x) => x.dex === dex && rowForms(x).some((f) => formPasses(dex, f, terms)));
    const base = rows.find((x) => !/\(/.test(x.name)) ?? rows[0];
    return rows.length > 1 ? displayName(base).replace(/ \(.*\)$/, '') : displayName(base); // "Burmy" for its cloaks, but "Mime (Jr)" as it is
  };
  // Only forms the string's region terms let through: an Alolan Raichu string doesn't cover Pikachu.
  const covered = coveredLine(s);
  const earlier = earlierDex(s).reverse().filter((d) => covered.includes(d));
  return { earlier: earlier.map(nameOf) };
}

/** "A, B and C". */
const listNames = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');

/* ---------- species that can still evolve ---------- */
/** "level 51, best buddy" */
const levelText = (r: Rule) => `level ${topLevel(r)}${r.bestBuddy ? ', best buddy' : ''}`;
/** For each league in the spreads, the spread allowing the highest CP. */
const topRules = (rules: Rule[]) => [...new Map(rules.map((r) => [r.league, r] as const).sort(([, a], [, b]) => topLevel(a) - topLevel(b))).values()];
/** "A, B or C". */
const orList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0] ?? '');
/** Up to three evolutions get a button each; Eevee's eight are named only. */
const EVO_BUTTONS = 3;
/** Up to this many evolutions and their Megas get their own buttons (Ralts: Gardevoir and Gallade, each with its Mega, and Kirlia). */
const PICK_BUTTONS = 6;
/** A species' name in a sentence: "Pikachu" for all its forms the search sorts together, not "Pikachu (all 9 forms)". */
const prose = (s: SpeciesRow) => (pickedForms(s).length > 1 ? displayName(s).replace(/ \(.*\)$/, '') : displayName(s));
/** Move focus without scrolling the page or opening a keyboard. */
const focusQuietly = (el: HTMLElement | null) => el?.focus({ preventScroll: true });
/** Cards that still fit on the list. */
const room = () => Math.max(0, MAX_TARGETS - state.targets.length);
/** Species the player replaced with all their evolutions this visit: no nudge to add them back. */
const sortedAsEvolutions = new Set<string>();
/** Cards made by one tap on "Sort for all": typing another species in one leaves the rest, which is said there. */
const madeTogether = new WeakSet<Target>();
/** The buttons to switch a card to an evolution (or its Mega), or a way to pick when there are too many. */
function pickButtons(i: number, choices: readonly SpeciesRow[], label: string, cls: string): string {
  const regular = choices.filter((x) => !x.mega);
  const shown = choices.length <= PICK_BUTTONS ? choices : regular.length <= EVO_BUTTONS ? regular : [];
  return shown.map((x) => `<button type="button" class="${cls}" data-evo-to="${i}|${x.id}">${label} ${esc(displayName(x))}</button>`).join('');
}
/** "Sort for all N", which replaces the card with one per choice: only when they all fit. */
function sortAllButton(i: number, choices: readonly SpeciesRow[], cls: string): string {
  if (choices.length < 2) return '';
  const label = `Sort for all ${choices.length}${choices.some((x) => x.mega) ? ', with Megas' : ''}`;
  return choices.length - 1 <= room()
    ? `<button type="button" class="${cls}" data-evo-all="${i}">${label}</button>`
    : `<button type="button" class="${cls}" disabled>${label}</button> <span>Only room for ${room()} more ${room() === 1 ? 'card' : 'cards'}.</span>`;
}
/** Under the species: what it evolves into (with a way to switch), or that it can't reach a league's cap. */
function evoHtml(i: number): string {
  const t = state.targets[i];
  const s = byId.get(t.species);
  if (!s) return '';
  const name = esc(prose(s));
  const later = laterForms(s);
  if (later.length) {
    const names = stagesText(s, later);
    const listed = later.filter((x) => !notListed([x]).length);
    // With an evolution on the list too, this one was added to be sorted as it is (Kirlia beside Gardevoir).
    if (listed.length) {
      const also = listed.length === later.length ? 'also on your list' : `${esc(listNames(listed.map(prose)))} ${listed.length === 1 ? 'is' : 'are'} on your list`;
      return `<p>${name} evolves into ${names} (${also}), so the IVs below are for ${name} as it is, with its own stats.</p>${capFacts(s, t.rules)}`;
    }
    const choices = evoChoices(s);
    const many = choices.length > PICK_BUTTONS && choices.filter((x) => !x.mega).length > EVO_BUTTONS;
    const mega = choices.some((x) => x.mega) ? ' or its Mega' : '';
    return `<p>${name} evolves into ${later.length > EVO_BUTTONS ? `${later.length} Pokémon (${names})` : names}. The IVs below use ${name}'s own stats. Sorting for an evolution${mega}?${many ? ' Type it in the box above.' : ''}</p><div class="row">${pickButtons(i, choices, 'Use', 'ghost small')}${sortAllButton(i, choices, 'ghost small')}</div>`;
  }
  return capFacts(s, t.rules);
}
/**
 * Facts about a card that depend only on its species and spreads, never on what else is listed: said the same
 * however the card came about (typed, added beside its evolution, sorted for all).
 */
function capFacts(s: SpeciesRow, rules: Rule[]): string {
  const name = esc(prose(s));
  const short = topRules(rules).map((r) => [r, shortOfCap(s, r)] as const).filter(([, top]) => top !== null);
  if (!short.length) return '';
  // One sentence per best CP: "under the Great and Ultra League caps" rather than the same sentence twice.
  const byTop = new Map<string, League[]>();
  for (const [r, top] of short) { const k = `${n(top!)} (${levelText(r)})`; byTop.set(k, [...new Set([...(byTop.get(k) ?? []), r.league])]); }
  return `<p>${[...byTop].map(([top, ls]) => `${name}'s best is CP ${top}, under ${ls.length === 1 ? `${inLeague(SHORT[ls[0]])}'s ${n(CAPS[ls[0]]!)} cap` : `the ${listNames(ls.map((l) => inLeague(SHORT[l])))} caps`}, so its IVs are ranked at its highest level.`).join(' ')}</p>`;
}
/** The spreads to copy onto an added species, without this one's stat limits: those whose cap it can reach (Little Cup always), or all if none. */
function spreadsFor(x: SpeciesRow, rules: Rule[]): { rules: Rule[]; off: string } {
  const fit = rules.filter((r) => r.league === 'little' || shortOfCap(x, r) === null);
  const keep = fit.length ? fit : rules;
  const off = [...new Set(rules.filter((r) => !keep.includes(r)).map((r) => inLeague(SHORT[r.league])))];
  return { rules: keep.map((r) => ({ ...r, ...NO_LIMITS })), off: off.length ? ` ${listNames(off)} left off for ${displayName(x)}: it can't reach the cap.` : '' };
}
/** Its evolutions stage by stage: "Shelgon, then Salamence"; a choice at one stage with "or" ("Gardevoir or Gallade"). */
function stagesText(s: SpeciesRow, later: readonly SpeciesRow[]): string {
  return evolutionStages(s, later).map((xs) => orList(xs.map((x) => esc(prose(x))))).join(', then ');
}
/** What a player sorting for this species' evolution might mean and hasn't listed yet: each evolution and its Megas.
 * A Mega and its regular form each count as listed only by themselves, since their spreads come from their own stats. */
function evoChoices(s: SpeciesRow): SpeciesRow[] {
  const ids = new Set(state.targets.map((t) => t.species));
  return withMegas(laterForms(s)).filter((x) => !ids.has(x.id));
}
/** Of these species, those not on the list yet (as stored: a Mega counts as its regular form). */
function notListed(xs: readonly SpeciesRow[]): SpeciesRow[] {
  const on = new Set(state.targets.flatMap((t) => { const r = byId.get(t.species); return r ? [storageForm(r).id] : []; }));
  return xs.filter((x) => !on.has(x.id));
}
/** Questions this device's player already answered with "yes, as it is", kept so they are asked once. */
function answered(key: string) {
  const known = new Set<string>(); // and for this visit, in case storage is unavailable
  const read = () => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); if (Array.isArray(v)) v.forEach((x) => typeof x === 'string' && known.add(x)); } catch { /* this visit only */ } return known; };
  return { read, add(xs: string[]) { xs.forEach((x) => read().add(x)); try { localStorage.setItem(key, JSON.stringify([...known].slice(-200))); } catch { /* kept for this visit */ } } };
}
/** Species and leagues to sort for as they are, under the cap. */
const CAP_KEY = 'ivsieve-under-cap-ok', underCap = answered(CAP_KEY);
/** Extra search terms meant as typed: to select only what they find, or with their "or" (see looseOr). */
const ONLY_KEY = 'ivsieve-only-ok', onlyThese = answered(ONLY_KEY);
/** Extra terms without a "!", which select only what they find: asked about before any string is written with them. */
const onlyAsks = () => onlyTerms(state.extraGuards).filter((t) => !onlyThese.read().has(t));
function onlyHtml(asks: string[]): string {
  return asks.map((t) => {
    const out = leftOut(t), meant = turnedAround(t);
    if (meant) return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude. Without the “!” it already leaves out Pokémon that ${meant === 'buddy0' ? 'have ever been your buddy' : 'have a second charged attack'}. With it, the strings would select <b>only</b> those.${state.guardsOff.includes(meant) ? '' : ' They are also kept under What to keep, so the strings would find nothing.'}</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">Leave them out (${esc(meant)})</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
    if (starsApart(t)) return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude. The game can't read a range of stars, so the strings could select those Pokémon.</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">Leave them out (${esc(out!)})</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
    return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude${out ? ', without a “!”' : ''}. The strings would then select <b>only</b> the Pokémon it finds, and leave out all others.</p>
      <div class="row">${out ? `<button type="button" data-only-out="${esc(t)}">Leave them out (${esc(out)})</button>` : ''}<button type="button" class="ghost" data-only-ok="${esc(t)}">Sort only those</button></div>${out ? '' : '<p class="hint">The game ignores “!” on this kind of term, so it can\'t be left out.</p>'}</div>`;
  }).join('');
}
/** Species whose strings wait for a tap: they can still evolve and can't reach a league's cap. */
function underCapAsks(): { i: number; s: SpeciesRow; leagues: League[] }[] {
  const ok = underCap.read();
  return state.targets.flatMap((t, i) => {
    const s = byId.get(t.species);
    // With one of its evolutions on the list too, this one is clearly meant as it is.
    const later = s ? laterForms(s) : [];
    const leagues = s && notListed(later).length === later.length ? askLeagues(s, t.rules).filter((l) => !ok.has(`${s.id}|${l}`)) : [];
    return s && leagues.length ? [{ i, s, leagues }] : [];
  });
}
function underCapHtml(asks: ReturnType<typeof underCapAsks>): string {
  return asks.map(({ i, s, leagues }) => {
    const name = esc(prose(s)), later = evoChoices(s);
    const lines = topRules(state.targets[i].rules).filter((r) => leagues.includes(r.league))
      .map((r) => `<p class="warn">${name} can't reach ${inLeague(SHORT[r.league])}'s ${n(CAPS[r.league]!)} cap: its best is CP ${n(shortOfCap(s, r) ?? 0)} (${levelText(r)}).</p>`).join('');
    const pick = pickButtons(i, later, 'Sort for', '') || `<button type="button" data-evo-pick="${i}">Choose an evolution</button>`;
    return `<div class="evo-ask">${lines}<p>If you're sorting for an evolution${later.some((x) => x.mega) ? ' or its Mega' : ''}, pick it so its stats are used.</p>
      <div class="row">${pick}${sortAllButton(i, later, '')}<button type="button" class="ghost" data-evo-ok="${i}">Use ${name} anyway</button></div></div>`;
  }).join('');
}

/** The note under the species: its words, then any Add buttons (a closed card shows only the buttons). */
function famText(i: number): string {
  const out = famBody(i), k = out.indexOf('<span class="evo-adds">');
  return k < 0 ? `<span class="ntext">${out}</span>` : `<span class="ntext">${out.slice(0, k)}</span>${out.slice(k)}`;
}
function famBody(i: number): string {
  const t = state.targets[i];
  const s = byId.get(t.species);
  const mega = s?.mega ? byId.get(s.mega) : undefined;
  const megaNote = s && mega ? `Ranked with ${esc(displayName(s))}'s stats. The strings sort regular ${esc(displayName(mega))} in storage, and keepers are protected at any CP because the game scales a Mega down to the league cap. ` : '';
  const stored = s && (mega ?? s);
  const forms = stored ? pickedForms(stored) : [];
  const sameStats = new Set(forms.map((f) => `${f.base.atk},${f.base.def},${f.base.hp}`)).size === 1;
  const kinds = stored ? kindsOf(stored) : [];
  const apart = kinds.length > 1 && new Set(kinds.map((k) => listNames([...new Set(k.map(displayName))]))).size > 1;
  const groupNote = apart ? `The strings tell ${esc(listNames(kinds.map((k) => k.map(displayName)).flat().filter((x, j, a) => a.indexOf(x) === j)))} apart by type, and judge each by its own stats. ` : new Set(forms.map(displayName)).size > 1 ? `The game's search can't tell ${esc(listNames(forms.map(displayName)))} apart, so they're sorted together. ${sameStats
    ? 'They have the same stats, so each league below applies to all of them alike. '
    : 'Each league below is ranked for each form with its own stats, and one is kept if it\'s a keeper as any of them, so a keeper for any form is never transferred. '}` : '';
  // A Mega's spreads come from its own stats: the regular form's best IVs, for using it without Mega Evolving, aren't
  // protected unless it's on the list as well.
  const regular = mega && !state.targets.some((x) => x.species === mega.id) ? [mega] : [];
  const listedIds = new Set(state.targets.map((x) => x.species));
  // This one's own Megas are ranked with their own stats: their best IVs need their own card.
  const ownMegas = !stored || s?.mega ? [] : withMegas([stored]).filter((x) => x.mega && !listedIds.has(x.id));
  const megaText = stored && ownMegas.length ? ` ${esc(prose(stored))}'s best IVs as ${orList(ownMegas.map((x) => esc(displayName(x))))} aren't protected unless you add ${ownMegas.length === 1 ? 'it' : 'them'}.` : '';
  const stays = stored?.stays ? `The game never lets you transfer ${esc(prose(stored))}, so use these strings to find which to keep, not to clear space. ` : '';
  if (!stored || !s || !t.family) return stays + megaNote + groupNote + (s ? addsHtml(i, s, regular, ownMegas, megaText) : '');
  const { earlier } = lineNames(stored); // what it evolves into is said under the species
  const nearest = [...earlier].reverse(); // as the Add buttons: Shelgon, then Bagon
  const pre = SPECIES.find((x) => x.dex === stored.from && laterForms(x).some((y) => y.id === stored.id));
  const preName = pre ? esc(prose(pre).replace(/ \(.*\)$/, '')) : ''; // "Burmy" for all its cloaks
  // Only one gender evolves into some (female Snorunt into Froslass). The search can't keep IVs apart by gender
  // within one Pokedex number cheaply, so both are judged alike: safe, a few more to look through.
  const needs = !genderOf(stored) && stored.needs;
  const covers = `Also covers ${esc(listNames(nearest))}: ${earlier.length === 1 ? 'it keeps its' : 'they keep their'} IVs when ${earlier.length === 1 ? 'it evolves' : 'they evolve'}.${needs && preName ? ` Only ${needs} ${preName} evolve into ${esc(prose(stored))}, and ${needs === 'female' ? 'male' : 'female'} ones are judged as ${esc(prose(stored))} too, so a few more stay for you to check.` : ''}`;
  // What else those earlier ones can become, and isn't on the list: an IV good only for that is not protected here.
  const onList = new Set(state.targets.map((x) => storageForm(byId.get(x.species) ?? stored).id));
  const others = otherBranches(stored).filter((x) => !onList.has(x.id));
  const otherMegas = withMegas(otherBranches(stored)).filter((x) => x.mega && !listedIds.has(x.id));
  const branch = others.length && preName ? ` ${preName} can also become ${orList(others.map((x) => `${esc(prose(x))}${eventOnly(x) ? ' (only during some events)' : ''}`))}. Its best IVs for ${others.length === 1 ? 'that' : 'those'}${otherMegas.length ? ` or ${otherMegas.length === 1 ? 'its Mega' : 'their Megas'}` : ''} aren't protected unless you add ${others.length + otherMegas.length === 1 ? 'it' : 'them'}.` : '';
  // The earlier ones are ranked as this one: their own best (to use them as they are) isn't protected.
  const stages = [...regular, ...earlierStages(stored).filter((x) => !onList.has(x.id) && !sortedAsEvolutions.has(x.id))];
  const adds = addsHtml(i, s, stages, [...ownMegas, ...(preName ? withMegas(others).filter((x) => !listedIds.has(x.id)) : [])], megaText + branch);
  return stays + megaNote + groupNote + (earlier.length ? covers + adds : `${notFrom(stored)}${adds}`);
}
/** For a species whose strings cover nothing it evolves from: why. A regional form's data can name an ordinary Pokémon that
 * can't become it in normal play (Koffing for Weezing (Galarian)). */
function notFrom(s: SpeciesRow): string {
  const from = SPECIES.find((x) => x.dex === s.from);
  if (!from) return `Covers only ${esc(prose(s))}: the game's data lists nothing that evolves into it.`;
  const name = esc(prose(from).replace(/ \(.*\)$/, ''));
  return `${name} can evolve into ${esc(prose(s))} only during some events, if at all, so this card leaves ${name} alone.`;
}
/** Close enough to a league's cap to be used there as it is: Chansey is, at 1,435. Little Cup is for Pokémon that haven't evolved. */
const usableAsIs = (x: SpeciesRow, rules: Rule[]) => rules.some((r) => CAPS[r.league] !== null && topCp(x, r) >= CAPS[r.league]! * 0.8);
/** The Pokémon ranked as this species but not as themselves (Salamence and Shelgon for Mega Salamence), then Add buttons
 * for them and for the other evolutions named before. Those whose best could well be wanted are in plain view, also on a
 * closed card; the rest (Marill, at most CP 528) fold into one line that names them. */
function addsHtml(i: number, s: SpeciesRow, stages: readonly SpeciesRow[], others: readonly SpeciesRow[], more = ''): string {
  const rules = state.targets[i].rules;
  const seen = [...stages.filter((x) => x.id === storageForm(s).id || usableAsIs(x, rules)), ...others], quiet = stages.filter((x) => !seen.includes(x));
  const text = (xs: readonly SpeciesRow[]) => { const one = xs.length === 1; return xs.length ? ` ${esc(listNames(xs.map(prose)))} ${one ? 'is' : 'are'} ranked as ${esc(prose(s))}, not as ${one ? 'itself' : 'themselves'}. To keep ${one ? 'its' : 'their'} own best IVs, for using ${one ? 'it' : 'them'} as ${one ? 'it is' : 'they are'}, add ${one ? 'it' : 'them'}.` : ''; };
  const buttons = (all: readonly SpeciesRow[]) => {
    if (!all.length) return '';
    const off = room() >= 1 ? '' : ' disabled';
    const each = all.length > PICK_BUTTONS ? '' : all.map((x) => `<button type="button" class="ghost small" data-evo-add="${i}|${x.id}"${off}>Add ${esc(displayName(x))}</button>`).join('');
    const many = all.length > 1 && all.length <= room() ? `<button type="button" class="ghost small" data-evo-add="${i}|${all.map((x) => x.id).join(',')}">Add all ${all.length}</button>` : '';
    const full = all.length > room() ? ` <span>${room() >= 1 ? `Only room for ${room()} more ${room() === 1 ? 'card' : 'cards'}.` : 'The list is full.'}</span>` : '';
    return `<span class="evo-adds">${each}${many}${full}</span>`;
  };
  const fold = quiet.length ? `<details class="as-is"><summary>Use ${esc(orList(quiet.map(prose)))} without evolving?</summary><p>${text(quiet).trim()}</p>${buttons(quiet).replace('class="evo-adds"', 'class="evo-more"')}</details>` : '';
  return `${text(seen.filter((x) => stages.includes(x)))}${more}${fold}${buttons(seen)}`;
}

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

const SHADOW_CHOICES: [Shadows, string][] = [['none', 'Leave out'], ['both', 'Include'], ['only', 'Only these']];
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
const OK_KEY = 'ivsieve-langok'; // the old one-confirmation-per-language check, read once to carry answers over
let sessionWords: WordStore | null = null; // in case storage is unavailable (private browsing, sandboxed frames)
/** This device's answers in the word-by-word check. Kept on the device only, never in a shared link. */
function readWords(): WordStore {
  if (sessionWords) return sessionWords;
  try {
    const st = parseWordStore(localStorage.getItem(WORDS_KEY));
    const old = localStorage.getItem(OK_KEY);
    if (old !== null) {
      let sigs: unknown = [];
      try { sigs = JSON.parse(old); } catch { /* unreadable */ }
      const carried = fromOldConfirmations(Array.isArray(sigs) ? sigs.filter((x): x is string => typeof x === 'string') : [], VERIFIED);
      for (const [lang, ws] of Object.entries(carried)) st[lang] = { ...ws, ...st[lang] };
      localStorage.setItem(WORDS_KEY, JSON.stringify(st));
      localStorage.removeItem(OK_KEY);
    }
    return st;
  } catch { return {}; }
}
function writeWords(st: WordStore) {
  try { localStorage.setItem(WORDS_KEY, JSON.stringify(st)); sessionWords = null; } catch { sessionWords = st; }
}
try { sessionStorage.removeItem('ivsieve-checkcounts'); localStorage.removeItem('ivsieve-langcheck'); } catch { /* counts from the old checks */ }
const langNow = () => usableLang(state.lang);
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
/** What holds the strings back (in English, only changed words). */
/** Languages checked word by word on a device are used like English: their default words need no check here, unless
 * the player chose to check them on this device (kept in this list). */
const CHECK_HERE_KEY = 'ivsieve-check-here';
let sessionCheckHere: string[] | null = null;
const checkHere = (): string[] => { if (sessionCheckHere) return sessionCheckHere; try { const v = JSON.parse(localStorage.getItem(CHECK_HERE_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
function setTrusted(lang: string, on: boolean) {
  const next = [...checkHere().filter((x) => x !== lang), ...(on ? [] : [lang])];
  try { localStorage.setItem(CHECK_HERE_KEY, JSON.stringify(next)); sessionCheckHere = null; } catch { sessionCheckHere = next; }
}
const canTrust = (lang: string) => lang !== 'english' && !!VERIFIED[lang];
const isTrusted = (lang: string) => canTrust(lang) && !checkHere().includes(lang);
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
/** The player's own word fixes for a language, so choosing it again needs no new check. */
const confirmedWords = (lang: string) => readDeviceLang()?.fixes?.[lang] ?? playerFixes(readWords(), lang);
const meaningOf = (w: string) => WORD_LIST.find(([k]) => k === w)?.[1] ?? w;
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
/** The open setup's game language and word fixes, for a new or reset setup. */
const myLang = (): Pick<State, 'lang' | 'words'> => ({ lang: state.lang, words: { ...state.words } });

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
    langNote = note;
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
/** A note under the game language picker: why the page just reloaded, or that names wait for a connection. */
let langNote = '';
/** Set once the player picks a language on this page (a reload then takes them back to the picker). */
let pickedLang = false;
/** The game language's names couldn't load (offline): tried again once the device is back online. */
let namesWait = false;
addEventListener('online', () => { if (namesWait) { namesWait = false; langNote = ''; namesLang = 'english'; refresh(true); } });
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
        if (adding) { adding = false; save(); }
        if (!added) (byAddress ? $('#app') : document.getElementById(mode === 'copy' ? 'bulk-copy' : 'link-in'))?.focus({ preventScroll: byAddress });
      },
    });
    bulk = m;
    f(m);
  }, () => {
    if (reloadIfStale('page')) return;
    tell(`Couldn't ${adding ? 'open the setups in this link. Check your connection, then open the link' : 'load this part of the page. Check your connection, then try'} again.`);
    if (adding) { adding = false; save(); } // the page goes on without them, so its address is its own again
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
let shownFor: { id: number; left: number; pieces: number } | null = null;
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
  lastInput = null; shownFor = null;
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

/** Where the keeper count comes from, so a total bigger than "top 100" doesn't look like a mistake. */
const ordinal = (k: number) => n(k) + (k % 100 >= 11 && k % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] ?? 'th');

function breakdownHtml(total: number, parts: Reason[]): string {
  if (!parts.length) return '';
  const bb = parts.some((p) => p.reason.includes('best buddy'));
  const forms = parts.some((p) => /\)$/.test(p.reason) && !p.reason.includes('best buddy'));
  // A top list that ran long because of ties is shown as its number plus the ties, so "top 100" never reads as 101.
  let ties = false;
  const rows = parts.flatMap(({ reason, count, top }, i) => {
    const row = (k: number) => `<li><b>${n(k)}</b> ${i ? 'more ' : ''}for ${esc(reason)}</li>`;
    if (top === undefined || count <= top) return [row(count)];
    ties = true;
    return [row(top), `<li><b>${n(count - top)}</b> more tied for ${ordinal(top)} place${/ with Atk /.test(reason) ? ' or, once rounded, reaching the Min Attack' : ''}</li>`];
  });
  const notes = [
    bb ? 'A best buddy is one level higher, so other IVs fit under the cap and rank best. Those are kept too.' : '',
    ties ? 'Tied IVs have exactly the same stats at their best level, so all are kept.' : '',
    forms ? 'Forms a search can\'t tell apart add theirs.' : '',
    'Each IV is counted once, under the first reason it is kept.',
  ].filter(Boolean);
  return `<details class="why-count"><summary>What makes up the ${n(total)} keeper IVs?</summary>
    <ul class="tight">${rows.join('')}</ul>
    <p class="meta">${notes.map(esc).join(' ')}</p></details>`;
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
  const key = iv.join('/'), why = tp.why.get(key);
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
/** Runs of consecutive whole levels, e.g. [1,2,3,7] -> "1 to 3 and 7". */
function levelRuns(ls: number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < ls.length; ) {
    let j = i; while (j + 1 < ls.length && ls[j + 1] === ls[j] + 1) j++;
    runs.push(i === j ? `${ls[i]}` : `${ls[i]} to ${ls[j]}`); i = j + 1;
  }
  return runs.length > 1 ? `${runs.slice(0, -1).join(', ')} and ${runs[runs.length - 1]}` : runs[0];
}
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

function ending(text: string): string {
  const cut = text.lastIndexOf('&', text.length - 12);
  return '…' + text.slice(cut >= 0 && text.length - cut <= 28 ? cut : Math.max(0, text.length - 20));
}

/**
 * Why the strings select none of a species: costumes are protected and every one counts as one (Armored Mewtwo), with where to
 * change it; otherwise a general pointer.
 */
function blindText(label: string, input: OptimizeInput): string {
  const none = `These strings can't select any ${label}`;
  return input.guards.includes('!costume') && input.entries.some((x) => x.label === label && x.formTerms?.includes('costume'))
    ? `${none}: every one counts as a costume in the game, and you protect Costume Pokémon. To sort them, turn off Costume under What to keep (for every species).`
    : `${none}, so every one stays. Check What to keep, and your own search terms there.`;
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

/** How each species does, when there are several: one average hides the one that sorts badly. */
function eachHtml(each: Record<string, number | null> | undefined, total: number): string {
  const xs = Object.entries(each ?? {}).sort(([, a], [, b]) => (b ?? -1) - (a ?? -1));
  if (xs.length < 2) return '';
  const pct = (v: number | null) => (v === null ? 'all protected' : `${(v * 100).toFixed(0)}%`);
  const [top] = xs, low = xs.filter(([, v]) => v !== null).pop();
  return `<details class="each"><summary>Left to check, by species: ${esc(top[0])} ${pct(top[1])}${low && low !== top ? ` to ${esc(low[0])} ${pct(low[1])}` : ''}</summary>
    <ul class="tight">${xs.map(([l, v]) => `<li>${esc(l)}: ${pct(v)}</li>`).join('')}</ul><p class="hint">To lower one, keep fewer IVs on its card: a smaller number, or one league less.${xs.every(([, v]) => v === null || v > total) ? ' The total above is lower because earlier evolutions they share count once there, but for each of them here.' : ''}</p></details>`;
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
  shownFor = { id: res.id, left, pieces: pieces.length };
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

/** The hint that a 20,000-character limit would leave noticeably fewer to check, when it would. */
function upsellHtml(compare: Outcome | null, left: number, pieces: number): string {
  const cmpLeft = compare && compare.result.pieces.length <= pieces ? compare.check.leftoverShare * 100 : null;
  return cmpLeft !== null && left - cmpLeft >= 0.5 ? `<p class="hint">With a 20,000-character limit, about ${cmpLeft.toFixed(1)}% would be left instead. Only switch if the paste test passes on your device at 20,000 characters: choose 20,000 under This device, then run it.</p>` : '';
}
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
/** While the page puts focus back after drawing, the species box shouldn't act as if the player had tapped it. */
let restoringFocus = false;
/** Keeps a typed name on its card until the game language's names are here (see namesLoaded). False if that card is gone. */
function lookUpTyped(i: number, typed: string): boolean {
  const t = state.targets[i];
  if (!t) return false;
  typedFor = { t, typed };
  showCard(i, true);
  const el = document.getElementById(`sp-${i}`) as HTMLInputElement | null;
  if (el) el.value = typed;
  setNote(t, `Game language: ${esc(langName(langNow()))}. Looking for "${esc(typed)}"…`);
  return true;
}
/** Its names couldn't load: what was typed is still to be looked up (once they are here), and the card says so. */
const namesMissing = (typed: string, lang: string) => `The ${esc(langName(lang))} names couldn't load, so "${esc(typed)}" can't be looked up yet. It will be once you're back online, or type the English name.`;
/** With the game language's names in: a setup name the page gave takes them too, and everything is drawn again. */
/** A name typed before its language was chosen: read again once that language's names are here. */
let typedFor: { t: Target; typed: string } | null = null;
function namesLoaded() {
  const s = typedFor && findSpecies(typedFor.typed), i = typedFor ? state.targets.indexOf(typedFor.t) : -1;
  if (typedFor && i >= 0) {
    const el = document.getElementById(`sp-${i}`) as HTMLInputElement | null;
    if (s && el) pickSpecies(el, s, true); else if (el) setNote(typedFor.t, `Nothing matches "${esc(typedFor.typed)}" in that language either. Check the spelling.`);
  }
  typedFor = null; namesWait = false;
  relabelSetups(englishName, speciesName);
  refresh(true);
  bulk?.follow();
}
/** Every setup still named after its species by the page (in the "from" names) is named again in the "to" names. */
function relabelSetups(from: (id: string) => string | undefined, to: (id: string) => string | undefined) {
  if (!store) return;
  const relabel = (list: Store) => list.setups.reduce((now, x) => {
    const nm = relabelName(x, x.id === openId && onScreen() ? state : x.state, from, to, now.setups.map((y) => y.name).filter((y) => y !== x.name));
    return nm === x.name ? now : renameSetup(now, x.id, nm);
  }, list);
  if (relabel(store) !== store) commit(relabel); // the caller draws the page
}
/** Before the game language changes: names the page gave in the old language go back to English, then follow the new one. */
const leavingLang = () => relabelSetups(speciesName, englishName);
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
  restoringFocus = true;
  renderSetupBar(); renderSession(fresh); renderTargets(fresh); renderOpts(fresh);
  restoringFocus = false;
}
/** After any change to the settings: draws the page (at once if the caller needs the result, otherwise right after the tap or
 * keystroke has been shown), saves, and builds the strings again. */
function refresh(now = false) {
  markStale();
  // Species names follow the game language: load its names (a small file), then draw again with them.
  if (langNow() !== namesLang) { const lang = namesLang = langNow(); void import('./app/localNames').then((m) => m.loadNames(lang)).then(() => { if (namesLang === lang) namesLoaded(); }, () => {
    if (namesLang !== lang || reloadIfStale(pickedLang ? 'lang' : 'page')) return;
    // Offline: English names for now, and another try once back online.
    namesWait = true;
    if (typedFor) setNote(typedFor.t, namesMissing(typedFor.typed, lang), true);
    langNote = `Species names will switch to ${langName(lang)} next time you're online.`;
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
  if (el.id === 'setup-name') { clearTimeout(renameTimer); renameTimer = window.setTimeout(flushRename, 400); return; }
  // Once whatever this input changes is in the settings: letters that change nothing yet leave Undo there.
  if (undoState) queueMicrotask(() => { if (undoKey !== JSON.stringify(state)) clearUndo(); });
  // A Japanese or Chinese keyboard may type full-width digits and signs: read them as the plain ones they look like.
  if (el instanceof HTMLInputElement && (el.inputMode === 'numeric' || el.inputMode === 'decimal' || el.id === 'o-extra')) {
    if ((e as InputEvent).isComposing) return; // mid-word: compositionend brings it back here
    const v = halfWidth(el.value), at = el.selectionStart;
    if (v !== el.value) { el.value = v; if (v.length >= (at ?? 0)) el.setSelectionRange(at, at); }
  }
  if (el.dataset.k === 'speciesName') typedFor = null; // typed anew since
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
  if (el.id === 'o-lang') { const lang = usableLang(el.value); leavingLang(); langNote = ''; pickedLang = true; namesWait = false; setWords(lang, confirmedWords(lang)); return refresh(true); }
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
  if (el.id === 'o-fresh') { askFresh = false; noteSaid(); freshBefore = null; sayFresh(slot(), el.checked); }
  if (map[el.id]) { (state as unknown as Record<string, unknown>)[map[el.id]] = el.checked; refresh(); }
});

/** Tell screen readers about something that happened elsewhere on the page. */
function announce(msg: string) {
  const a = document.getElementById('announce');
  if (!a) return;
  a.textContent = '';
  setTimeout(() => (a.textContent = msg), 50);
}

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

/* ---------- color theme ---------- */
const THEME = 'ivsieve-theme';
export function applyTheme(t: string) {
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
const THEMES: [string, string][] = [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']];
let theme = 'system';
/** As chosen on this device. */
const themeNow = () => { try { theme = localStorage.getItem(THEME) ?? 'system'; } catch { /* this visit's */ } return ['light', 'dark'].includes(theme) ? theme : 'system'; };
function setTheme(t: string) {
  theme = t;
  applyTheme(t);
  try { if (t === 'system') localStorage.removeItem(THEME); else localStorage.setItem(THEME, t); } catch { /* this visit only */ }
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
    withUndo(off.length ? `Species cleared. Still not kept, as you chose for new setups: ${listNames(off)}.` : 'Species cleared, and every usual protection is on.', () => { state = next; askFresh = false; });
    return;
  }
  if (b.id === 'try-again') { flushRename(); return location.reload(); }
  if (b.id === 'dismiss-example') { firstVisit = false; return renderTargets(); }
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
    withUndo(`${done}${tipText}`, () => { drafts = {}; askFresh = false; state = { ...anew(), ...myLang(), maxLen: state.maxLen }; });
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
  if (b.id === 'shared-back') { restoreOwnLang(); sharedPending = false; view = {}; if (store) openSetup(setupById(store, openId) ? openId : store.current); return; }
  if (b.id === 'shared-close') { keptName = ''; renderSetupBar(); return; }
  if (b.id === 'link-close') { linkNote = null; brokenLink = false; renderSetupBar(); return; }
  if (b.id === 'deleted-keep') { const kept = persist(); renderSetups(); return announce(kept ? 'Saved again on this device.' : `Not saved: you have ${MAX_SETUPS} setups. Delete one first.`); }
  if (b.id === 'deleted-open') { if (store) openSetup(store.current); return; }
  if (b.id === 'link-replace-no') { confirmReplace = false; renderSetupBar(); (document.getElementById('link-lang') as HTMLElement | null)?.focus(); return; }
  if ((b.id === 'link-lang' || b.id === 'link-replace-yes') && linkNote?.lang) {
    const c = linkNote.lang;
    if (b.id === 'link-lang' && c.using === 'own' && fixesLost().length) { confirmReplace = true; renderSetupBar(); (document.getElementById('link-replace-no') as HTMLElement | null)?.focus(); return; }
    confirmReplace = false;
    c.using = c.using === 'own' ? 'link' : 'own';
    const pick = c.using === 'own' ? c.own : c.link;
    if (c.link.lang !== c.own.lang) {
      if (c.using === 'link') fixesBefore = { ...(readDeviceLang()?.fixes?.[c.link.lang] ?? {}) };
      else if (fixesBefore) { const d = readDeviceLang(); if (d) writeDeviceLang({ lang: pick.lang, words: { ...pick.words }, chosen: true, fixes: { ...d.fixes, [c.link.lang]: fixesBefore } }); fixesBefore = null; }
    }
    if (pick.lang !== state.lang) leavingLang();
    setWords(pick.lang, pick.words);
    if (sharedPending) savedKey = canonical(state); // part of opening the link, not an edit: saved only on Keep or a real change
    renderSetupBar();
    (document.getElementById('link-lang') as HTMLElement | null)?.focus();
    announce(`Using ${langName(pick.lang)}.`);
    return refresh(true);
  }
  if (b.id === 'shared-rename') {
    keptName = ''; renderSetupBar();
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
  if (b.dataset.useLang) { const lang = usableLang(b.dataset.useLang); leavingLang(); langNote = ''; pickedLang = true; namesWait = false; setWords(lang, confirmedWords(lang));
    const el = b.closest('.card')?.querySelector<HTMLInputElement>('[data-k=speciesName]');
    typedFor = null;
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
  if (b.id === 'fresh-yes') { state.fresh = true; askFresh = false; noteSaid(); sayFresh(slot(), true); return refresh(true); }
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

/* ---------- species autocomplete (ARIA combobox with a listbox popup) ---------- */

const suggestions = new Map<HTMLInputElement, { list: SpeciesRow[]; active: number }>();
const listOf = (el: HTMLInputElement) => document.getElementById(el.getAttribute('aria-controls')!) as HTMLUListElement;
const shintOf = (el: HTMLInputElement) => el.closest('.card')!.querySelector('[data-shint]') as HTMLElement;

function closeSuggestions(el: HTMLInputElement) {
  const ul = listOf(el);
  if (ul) { ul.hidden = true; ul.innerHTML = ''; }
  el.setAttribute('aria-expanded', 'false');
  el.removeAttribute('aria-activedescendant');
  suggestions.delete(el);
}

function setActive(el: HTMLInputElement, active: number) {
  const st = suggestions.get(el);
  if (!st) return;
  st.active = active;
  const ul = listOf(el);
  ul.querySelectorAll('[role=option]').forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
  const li = active >= 0 ? (ul.children[active] as HTMLElement | undefined) : undefined;
  if (li) { el.setAttribute('aria-activedescendant', li.id); li.scrollIntoView?.({ block: 'nearest' }); }
  else el.removeAttribute('aria-activedescendant');
}

function showSuggestions(el: HTMLInputElement) {
  const t = state.targets[+el.dataset.t!];
  const typed = el.value.trim();
  const scored = searchScored(typed), list = scored.map((x) => x.s);
  if (!typed || !list.length) {
    closeSuggestions(el);
    // Its language's names aren't here yet: that says nothing about the spelling.
    if (namesWait && typed.length >= 2) { typedFor = { t, typed }; return setNote(t, namesMissing(typed, langNow()), true); }
    const several = typed.split(/[,;、，/]+/).filter((x) => findSpecies(x)).length > 1;
    const say = several ? 'One species at a time: pick the first, then use “Add another species” for the next.' : typed.length >= 2 ? `Nothing matches "${esc(typed)}". Check the spelling, or try fewer letters. A Pokémon or Mega announced but not out may not be in our data yet. Names follow your game language, under This device.` : '';
    const phone = phoneLang(navigator.language ?? '');
    return setNote(t, say + (!several && typed.length >= 2 && langNow() === 'english' && phone ? ` <button type="button" class="ghost small" data-use-lang="${phone}">My game is in ${esc(langName(phone))}</button>` : ''));
  }
  // Enter picks only a close match: letters that merely appear in order ("Ditto" in "Diglett") are offered, not chosen.
  const sure = scored[0].score <= CONFIDENT;
  setNote(t, sure ? '' : `No close match for "${esc(typed)}". Tap a suggestion, or keep typing.`);
  const ul = listOf(el);
  const exact = findSpecies(typed);
  // Highlight the closest match, so Enter picks it. Typed text is matched loosely; it is not shown as HTML.
  ul.innerHTML = list.map((s, j) => `<li role="option" id="${ul.id}-${j}" data-pick="${j}" aria-selected="false"><span>${esc(bothNames(s))}</span><small>#${s.dex}</small></li>`).join('');
  ul.hidden = false;
  el.setAttribute('aria-expanded', 'true');
  suggestions.set(el, { list, active: -1 });
  setActive(el, exact ? list.indexOf(exact) : sure ? 0 : -1);
}

/** Selects a box's text once the tap has placed the caret, unless something was typed meanwhile: that would be replaced by the next letter. */
function selectSoon(el: HTMLInputElement, then?: () => void) {
  const v = el.value;
  setTimeout(() => { if (el.value === v) el.select(); then?.(); });
}
/** The box a species was just picked in, which keeps the focus: tapping it again starts over, as tapping it from elsewhere does. */
let justPicked: HTMLInputElement | null = null;
document.addEventListener('click', (e) => { if (e.target === justPicked && justPicked) { selectSoon(justPicked); showSuggestions(justPicked); } justPicked = null; }); // selected after the tap has placed the caret (Safari does so last)
/** Cards whose species was typed as "Shadow …": the choice that asks for is made elsewhere, so it is offered right there. */
const typedShadow = new WeakSet<Target>();
function shadowHint(t: Target, i: number): string {
  if (!typedShadow.has(t)) return '';
  const now = shadowsOf(state);
  return `<div class="hint" data-key="shadow" id="shadow-${i}" role="group" aria-label="Shadow Pokémon">Shadow Pokémon, for every species here:<div class="row">${
    SHADOW_CHOICES.map(([v, l]) => `<button type="button" class="ghost small" data-shadows="${v}" aria-pressed="${v === now}">${l}</button>`).join('')}</div></div>`;
}
function pickSpecies(el: HTMLInputElement, s: SpeciesRow, fromList: boolean) {
  const i = +el.dataset.t!;
  const t = state.targets[i];
  if (splitShadow(el.value).shadow) typedShadow.add(t); else typedShadow.delete(t);
  if (fromList) { el.value = displayName(s); el.select(); setTimeout(() => { justPicked = el; }); closeSuggestions(el); announce(`${displayName(s)} chosen.${typedShadow.has(t) ? ' Whether to sort Shadow ones is asked below the box.' : ''}`); }
  firstVisit = false;
  setSpecies(t, s.id);
  const others = () => new Set(state.targets.filter((x) => x !== t && x.species !== t.species && madeTogether.has(x)).map((x) => x.species)).size;
  const ask = fromList && madeTogether.has(t) && others() > 0;
  if (ask) madeTogether.delete(t);
  setNote(t, ask ? (_, k) => (others() ? `You're still sorting ${others()} other species. <button type="button" class="ghost small" data-only="${k}">Sort only ${nameNow(t)}</button>` : '') : '');
}

function choose(el: HTMLInputElement, j: number) {
  const s = suggestions.get(el)?.list[j];
  if (!s) return;
  pickSpecies(el, s, true);
  refresh();
}

document.addEventListener('keydown', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'link-in' && e.key === 'Enter') { e.preventDefault(); return openPastedLink(); }
  if (el.dataset?.k !== 'speciesName') return;
  const st = suggestions.get(el);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!st) return showSuggestions(el);
    const n = st.list.length;
    setActive(el, e.key === 'ArrowDown' ? (st.active + 1) % n : (st.active - 1 + n) % n);
  } else if (e.key === 'Enter' && st && st.active >= 0) {
    e.preventDefault();
    choose(el, st.active);
  } else if (e.key === 'Escape' && st) {
    e.preventDefault();
    closeSuggestions(el);
  }
});

// pointerdown keeps focus in the box, so the list doesn't close before the tap lands.
document.addEventListener('pointerdown', (e) => {
  const li = (e.target as HTMLElement).closest?.('[data-pick]') as HTMLElement | null;
  if (li) e.preventDefault();
});
document.addEventListener('click', (e) => {
  const li = (e.target as HTMLElement).closest?.('[data-pick]') as HTMLElement | null;
  if (!li) return;
  const ul = li.closest('ul')!;
  const el = document.querySelector(`[aria-controls="${ul.id}"]`) as HTMLInputElement;
  choose(el, +li.dataset.pick!);
});

/** The species box whose note is being tapped. Safari doesn't say where the focus goes, as it gives buttons none. */
let pressing: HTMLInputElement | null = null;
document.addEventListener('pointerdown', (e) => {
  const note = (e.target as HTMLElement).closest?.('[data-shint] button') ? (e.target as HTMLElement).closest('.card') : null;
  pressing = note?.querySelector<HTMLInputElement>('[data-k=speciesName]') ?? null;
});
for (const end of ['click', 'pointercancel']) document.addEventListener(end, () => { pressing = null; });

document.addEventListener('focusout', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset?.k !== 'speciesName') return;
  closeSuggestions(el);
  if (pressing === el || shintOf(el).contains(e.relatedTarget as Node | null)) return; // on the way to a button in the note: it must still be there
  const typed = el.value.trim(), t = state.targets[+el.dataset.t!];
  const s = t && byId.get(t.species);
  if (!typed && s) {
    // An empty box doesn't drop the species: put its name back, and say so.
    el.value = displayName(s);
    setNote(t, (x) => `Still sorting for ${nameNow(x)}.${state.targets.length > 1 ? ' To drop it, use Remove this species.' : ''}`);
  } else if (s && findSpecies(typed) === s && splitShadow(typed).shadow) {
    el.value = displayName(s); // what is said about Shadow ones stays under the box
  } else if (typed && !findSpecies(typed) && !(namesWait && typedFor?.t === t)) {
    setNote(t, (x) => (nameNow(x) ? `"${esc(typed)}" isn't a species name, so the tool is still using ${nameNow(x)}. Pick a name from the list.` : `"${esc(typed)}" isn't a species name. Pick a name from the list.`), true);
  }
});

// A Japanese or Korean keyboard finishes a word: read it now (input while composing is skipped).
document.addEventListener('compositionend', (e) => { const el = e.target as HTMLElement; if (el instanceof HTMLInputElement) el.dispatchEvent(new Event('input', { bubbles: true })); });
// Tapping the species box selects its text, so typing replaces the current name, and shows what its text matches
// again (a half-typed "azu" left behind gets its suggestions back).
document.addEventListener('focusin', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset?.k === 'speciesName' && !restoringFocus) selectSoon(el, () => { if (document.activeElement === el && el.value.trim()) showSuggestions(el); });
});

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
    store = latest;
    // Deleted in another tab: keep it on screen and say so, rather than switch setups without a word.
    if (!own && !sharedPending && openId && !deletedName) deletedName = (before && setupById(before, openId)?.name) || 'This setup';
    if (own && !sharedPending) {
      deletedName = ''; // or brought back there with Undo
      const step = reconcile(own, { key: seenKey, rev: seenRev, unsaved: canonical(state) !== savedKey });
      if (step === 'rewrite') persist();
      if (step === 'follow') {
        if (undoState?.kind === 'state') clearUndo(); // its settings were replaced; a deleted setup can still come back
        state = opened(own); noteSaid(); savedKey = canonical(state);
        news = true;
      }
      if (step !== 'keep') see();
      if (freshRunsOut()) news = true;
    }
  }
  const d = readDeviceLang();
  if (d && langKey(d) !== langSeen && langKey(state) === langSeen) { setWords(d.lang, d.words); langSeen = langKey(d); news = true; }
  // The paste limit too: a stale higher one could be cut off by the game.
  if (deviceLen() !== state.maxLen) { state.maxLen = deviceLen(); lenCustom = false; news = true; }
  // The word check's answers are read from the device each time they're used: strings built on other answers are out of date.
  if (news) drafts = {};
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
