/* The settings on screen and where they are kept: this tab's setup, the address that holds it, and what a link brought. Reading and
   saving them happens here; the page draws them (see connect). Values are read by name, and changed from outside through set…(). */
import { coveredCells, displayName, storageForm } from '../data';
import { digest, moveCopies, newGuards } from './copies';
import { readDeviceLang, storedLen, writeDeviceLang, writeDeviceLen, type DeviceLang } from './device';
import { announce } from './dom';
import { phoneLang } from './i18n';
import { forAll, loadAll, noteKind } from './kind';
import { adjustForNewcomer, type Adjusted } from './linkSafety';
import { byId } from './plan';
import { addressOf, carryFresh, forgetAddress, freshHolds, isTabAddress, readStore, rememberAddress, setTabSetup, storageWorks, tabSetup, writeStore } from './setupStore';
import { MAX_SETUPS, addSetup, addSetups, autoName, byId as setupById, canonical, followName, fresh, isUntouchedExample, matchSetup, renameSetup, updateSetup, type Setup, type Store } from './setups';
import { readStarts } from './starts';
import { ANDROID_SAFE, OPTIONAL_GUARDS, clampLen, decodeState, encodeState, example, extraTerms, firstForAll, linksIn, migrate, shadowsOf, type State } from './state';
import { longLink, shortLink } from './zip';

/** What the page does when the settings change here, handed over with connect(). */
interface Page {
  renderSetups: () => void; renderSetupBar: () => void; renderOpts: () => void;
  draw: () => void;
  /** Saves, draws and builds the strings again: now, or after a short pause (later). now: draws before anything else runs. */
  refresh: (now?: boolean) => void;
  later: () => void;
  clearUndo: () => void;
  /** An edit saved the link on screen as a setup of this name. */
  tellSaved: (name: string) => void;
  /** The part of the page for all species couldn't be loaded. */
  noPart: () => void;
}
export let page: Page;
export function connect(p: Page) { page = p; }
/** Draws the setups once the change is done (none are drawn yet while the page opens). */
const setupsChanged = () => queueMicrotask(() => page?.renderSetups());

/** This tab's view of the saved setups (null: nothing saved on this device yet). */
export let store: Store | null = readStore();
/** Someone (as the page opened) who used this before today, whose strings saved in the game may lack later protections. */
export const returning = !!store && !isUntouchedExample(store);
if (!returning) newGuards(false); // knows them all from the start
/** The setup this tab has open. */
export let openId = '';
/** A shared link whose settings match none of the saved setups: shown, but saved only once the player adds or edits it. */
export let sharedPending = false;
/** After an edit saved a shared link: its name, for the note at the top. */
export let keptName = '';
/** A link that couldn't be read (cut off when copied, for example): said at the top instead of silently ignored. */
export let brokenLink = false;
// A link in short form becomes the long one it stands for before anything reads the address. What isn't one, or a link cut off
// right after its "=", is said to be unreadable like any other damaged link (see boot).
const given = new URLSearchParams(location.hash.slice(1)), zipped = given.has('s') ? null : given.get('z');
if (zipped) {
  try { history.replaceState(null, '', `${location.pathname}#s=${longLink(linksIn(`#z=${zipped}`)[0].value)}`); } catch { brokenLink = true; }
} else brokenLink = /^#[sz]=$/.test(location.hash);
/** The open setup's name when another tab deleted it: its settings stay on screen until kept or left. */
export let deletedName = '';
/**
 * What's on screen, as opposed to which setup it's saved in: replaced only when the player goes to other settings
 * (opening a setup, going back from a link). Undo holds it, so it can tell whether it still applies.
 */
export let view = {};
/** The settings the fields on screen were drawn for: when other settings take their place (another setup, Undo, a change from
 * another tab), text typed but not taken yet goes too. Otherwise fields keep it, with its error, however often they are redrawn. */
export let drafts = {};
export let canStore = storageWorks();
/** The setup an opened address belonged to before (an old bookmark of this device's own page), named in the note about it. */
export let ownLink = '';
/** The address is that of a setup deleted since. */
export let goneLink = false;
/** The open setup was saved as "never powered up", some time ago: the page asks whether that is true of the catches there now. */
export let askFresh = false;
/** What it was said about, for the question. */
export let askWhy: 'earlier' | 'fewer' = 'earlier';
/** True on a first visit (nothing saved and no shared link): the page shows all species, or an example of picked ones, to start from. */
export let firstVisit = false;
/** What was made safe, or worth knowing, in settings opened from someone else's link (shown in the note at the top). */
export let linkNote: Adjusted | null = null;

/* ---------- the game language: one per device, not per setup ---------- */
/** The device's language, set up on first run from the setup last open here (setups used to keep their own). */
export function deviceLang(): DeviceLang {
  const d = readDeviceLang();
  if (d) return d;
  const cur = store && setupById(store, store.current);
  if (!cur) return { lang: 'english', words: {}, chosen: false };
  const init = { lang: cur.state.lang, words: { ...cur.state.words }, chosen: !isUntouchedExample(store!) || cur.state.lang !== 'english' };
  writeDeviceLang(init);
  return init;
}
/* ---------- characters per paste: one per device (it is the device that cuts a long paste), not per setup ---------- */
/** This device's paste limit: as set here; on first run, the setup open here (only ever raised on this device); else 5,000. */
export function deviceLen(): number {
  const set = storedLen();
  if (set !== null) return set;
  const cur = store && setupById(store, store.current);
  const len = cur ? clampLen(cur.state.maxLen) : ANDROID_SAFE;
  if (cur) writeDeviceLen(len);
  return len;
}
export const langKey = (d: Pick<State, 'lang' | 'words'>) => JSON.stringify([d.lang, Object.entries(d.words).sort()]);
/** The device's game language as this tab last read or wrote it: only a change made here since then is ever written. */
export let langSeen = '';
/** Settings with this device's game language in place of whatever a setup or link stored. */
const withDevice = (st: State): State => { const d = deviceLang(); langSeen = langKey(d); return { ...st, lang: d.lang, words: { ...d.words }, maxLen: deviceLen() }; };
/** A saved setup, as it opens on this device now. */
export function opened(x: Setup): State {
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
  const unused = !tab && isTabAddress(h); // what a first visit shows, never changed here: nothing to come back to but its kind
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
    if (!linked) { firstVisit = true; return withDevice(unused && !decodeState(h).all ? example() : firstForAll()); }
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
export let state = boot();
/** Settings as last saved, so only real changes are written (see save). */
export let savedKey = canonical(state);
if (openId) setTabSetup(openId);
/** The setup on screen, if it is one: none while a link waits to be kept, or after another tab deleted it. */
export const onScreen = () => (sharedPending || deletedName ? undefined : store && setupById(store, openId));

/** A link on screen that isn't a setup yet, by what it asks for: the same link again is the same one. */
const linkSlot = `link:${digest(savedKey)}`;
/** Where this device keeps what was done with the settings on screen (copied, or said about their catches): under their setup,
 * and until they are one, under a name of their own, never under the setup they are shown instead of. */
export const slot = () => (sharedPending ? linkSlot : openId || 'new');
/** The settings on screen became a setup: what was kept about them goes along. */
function settle(from: string) { moveCopies(from, openId); carryFresh(from, openId, true); }

export const speciesName = (id: string) => { const s = byId.get(id); return s && displayName(s); };
export const englishName = (id: string) => byId.get(id)?.name;
export const setupNames = () => store?.setups.map((x) => x.name) ?? [];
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
export let copiedFrom = '', pendingCopy = '';

/** The open setup as last read or written here: what its saved settings were, and its count of changes (see reconcile). */
export let seenKey = '', seenRev = 0;
export const see = () => { const x = store && setupById(store, openId); if (x) { seenKey = canonical(x.state); seenRev = Math.max(seenRev, x.rev ?? 0); } };
const seeNew = () => { seenRev = 0; see(); };
seeNew();
/** The one way the saved setups change: from the list as it is now, so what other tabs saved meanwhile stays. */
export function commit(change: (latest: Store) => Store): boolean {
  const latest = readStore() ?? store;
  if (!latest) return false;
  store = change(latest);
  const saved = writeStore(store);
  if (saved !== canStore) { canStore = saved; if (!saved) announce("This browser isn't saving your settings. Copy a link to this setup to keep it."); setupsChanged(); }
  return saved;
}
/** Saves the settings on screen in the open setup. False if the list is full, so they are only on screen (and the note says so). */
export function persist(): boolean {
  const was = openId, from = slot();
  let full = false;
  commit((latest) => {
    const cur = setupById(latest, openId);
    if (cur) {
      // A name the page gave follows the species until the player renames it (so a copy doesn't stay "Medicham (2)").
      const name = followName(cur, cur.state, state, speciesName, latest.setups.filter((x) => x.id !== openId).map((x) => x.name), englishName);
      const next = updateSetup(latest, openId, state, seenRev);
      if (name === cur.name) return next;
      setupsChanged();
      return renameSetup(next, openId, name);
    }
    if (!openId && isUntouchedExample(latest)) { openId = latest.setups[0].id; return updateSetup(latest, openId, state); } // another tab saved only the example meanwhile
    // Deleted in another tab while open here (or never saved): keep these settings as a setup rather than lose them.
    const name = deletedName || setupById(store ?? latest, openId)?.name || autoName(state, speciesName, latest.setups.map((x) => x.name));
    if (latest.setups.length >= MAX_SETUPS) { full = true; if (openId) deletedName = name; return latest; } // no room: stays on screen, unsaved, and never in another setup's place
    if (deletedName) { deletedName = ''; setupsChanged(); }
    const added = addSetup(latest, state, name);
    openId = added.id;
    return added.store;
  });
  if (full) { page.renderSetupBar(); return false; }
  if (!store) { // the first setup, named after its species, if it has one
    const first = fresh(state, followName({ name: 'My setup' }, state, state, speciesName, []));
    store = first; openId = first.current;
    commit((latest) => latest);
    setupsChanged();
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
export const noteSaid = () => { saidFor = { st: state, of: letIn() }; };
/** Whether the settings now take in catches it wasn't said about: more days, other species or forms, or ones that were protected. */
function freshWidened(): boolean {
  const now = letIn();
  if (!saidFor || saidFor.st !== state) noteSaid();
  const { days, all, held } = saidFor!.of;
  return now.days > days || [...now.all].some((x) => !all.has(x)) || held.some((t) => !now.held.includes(t));
}
/** "Never powered up" was said about other catches by now (an earlier batch, or fewer of them): no edit carries it on, it is asked again. */
export function freshRunsOut(): boolean {
  const widened = state.fresh && freshWidened();
  if (!state.fresh || !(widened || !freshHolds(slot()))) return false;
  const edited = canonical(state) !== savedKey;
  state = { ...state, fresh: false }; saidFor = null;
  if (!edited) savedKey = canonical(state);
  askWhy = widened ? 'fewer' : 'earlier';
  return askFresh = true;
}
noteSaid();
/** Whether these are the settings a first visit starts with, of either kind. */
function isStart() { return canonical(state) === canonical(state.all ? firstForAll() : example()); }
/** The page opened on someone's settings, not on this device's own or what a first visit shows. */
export const byLink = !!linkNote && !isStart();
// A link opened on a device with nothing to protect (nothing saved, or only the untouched example) is saved at once, so a reload keeps it.
if (linkNote && !sharedPending) persist();

/** Saves the settings on screen, if they changed since. With no room for them they still count as changed: the next save tries again. */
function saveSetup() {
  const key = canonical(state);
  if (key === savedKey) return;
  savedKey = key;
  if (!(sharedPending ? keepShared() : persist())) savedKey = '';
}
/** The part of the address after "#" as this page opened or last wrote it. */
export let address = location.hash;
/** Another link is being opened over these settings: the page is about to load it, so its address stays. */
const linkOpening = () => location.hash !== address && LINK.test(location.hash);
/** An address that opens settings: one setup, or several to add. */
export const LINK = /^#[szb]=/;
/** The page was opened with a link to several setups, not added or closed yet: its address stays, so a reload asks again. */
export let adding = location.hash.startsWith('#b=');
export function saveLang() {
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
export function saveNow() { if (unsaved()) save(); }
/** The same as the page goes away. Too late to change its address, so a reload brings the old one: remembered as this setup's,
 * it opens the setup as saved here. */
export function saveLeaving() {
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
export function shareLink(): string {
  const s = encodeState(state);
  makeShort(s);
  return `${location.href.split(/[?#]/)[0]}#${shortForm ? `z=${shortForm}` : `s=${s}`}`;
}

/** Saves after every change. The address always holds the settings (a link that opens them too, longer than the one to share); the device keeps them once they change. */
export function save() {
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
  if ((onScreen() || isStartHere()) && canStore) rememberAddress(link, openId); else forgetAddress();
}

/** What a first visit shows, unchanged: not a setup, and not from a link. */
const isStartHere = () => !openId && !sharedPending && !linkNote && !deletedName && isStart();
/** On a first visit with nothing changed yet, the switch between the kinds only shows the other start: neither is worth saving. */
export function otherStart(all: boolean) {
  page.clearUndo();
  view = {}; drafts = {};
  state = withDevice(all ? firstForAll() : example());
  noteSaid();
  savedKey = canonical(state);
  page.draw();
  page.later();
}

/** Saves the shared settings on screen as a new setup: under the name the player gave them ('' for their species), or on the
 * first edit (no name asked yet), which the note at the top then tells. Null if the list is full. */
export function keepShared(name?: string): Setup | null {
  const from = slot();
  let kept: Setup | undefined;
  commit((latest) => {
    const r = addSetups(latest, [{ name: name ?? '', state: migrate(state) }], speciesName);
    kept = r.added[0];
    return kept ? { ...r.store!, current: kept.id } : latest;
  });
  if (!kept) { page.renderSetupBar(); return null; } // stays on screen, unsaved: the note says why
  openId = kept.id;
  sharedPending = false; ownLink = '';
  if (name === undefined) keptName = kept.name; else linkNote = null;
  savedKey = canonical(state);
  settle(from);
  setTabSetup(openId);
  seeNew();
  page.renderSetups();
  if (name === undefined && canStore) page.tellSaved(kept.name);
  return kept;
}
/** What the note about a link on screen says, to put back with unkeep(). */
export const linkShown = () => ({ note: linkNote, own: ownLink, open: openId });
/** The setup just saved from a link was taken out again (Undo): its settings are on screen as the link's, as before. */
export function unkeep(was: ReturnType<typeof linkShown>) {
  const from = openId;
  openId = was.open; linkNote = was.note; ownLink = was.own;
  sharedPending = true;
  moveCopies(from, slot()); carryFresh(from, slot(), true);
  setTabSetup(openId);
  seeNew();
}

/** Opens another setup. The screen updates right away; the strings follow after a short pause (arrow keys in the list switch on every press). */
export function openSetup(id: string, quiet = false) {
  const st = store && setupById(store, id);
  if (!st) return;
  // The part for all species comes first: the page is never drawn without it.
  if (st.state.all && !forAll) return void loadAll().then(() => openSetup(id, quiet), () => page.noPart());
  // An iPhone leaves the focus in the name box when a button is tapped. Left now, while its setup is open, or its text would name this one.
  const box = document.activeElement as HTMLElement | null;
  if (box?.id === 'setup-name') box.blur();
  page.clearUndo();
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
  noteKind(!!state.all, id);
  firstVisit = false;
  page.draw();
  page.later();
  if (!quiet) announce(`Opened ${st.name}.`);
}

/** What a setup starts from here: the example, keeping what the player chose for new setups on this device. */
export const anew = (): State => ({ ...example(), ...readStarts() });

export function setPendingCopy(v: typeof pendingCopy) { pendingCopy = v; }
export function setStore(v: typeof store) { store = v; }
export function setLangSeen(v: typeof langSeen) { langSeen = v; }
export function setState(v: typeof state) { state = v; }
export function setAskFresh(v: typeof askFresh) { askFresh = v; }
export function setDrafts(v: typeof drafts) { drafts = v; }
export function setAdding(v: typeof adding) { adding = v; }
export function setFirstVisit(v: typeof firstVisit) { firstVisit = v; }
export function setSharedPending(v: typeof sharedPending) { sharedPending = v; }
export function setView(v: typeof view) { view = v; }
export function setKeptName(v: typeof keptName) { keptName = v; }
export function setLinkNote(v: typeof linkNote) { linkNote = v; }
export function setBrokenLink(v: typeof brokenLink) { brokenLink = v; }
export function setSavedKey(v: typeof savedKey) { savedKey = v; }
export function setDeletedName(v: typeof deletedName) { deletedName = v; }
