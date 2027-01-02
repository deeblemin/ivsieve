/* The setups line at the top: picking, naming, adding and deleting setups, and the note about a shared link. */
import { readDeviceLang, writeDeviceLang } from './device';
import { $, announce, esc, focusQuietly } from './dom';
import { leavingLang, meaningOf, myLang, setLangNote, setNamesWait, setWords } from './gameLang';
import { langName, LANGUAGES } from './i18n';
import { forAll, lastOfKind, loadAll, noteKind } from './kind';
import { langLine, noteLines, wordDiff } from './linkSafety';
import { keepingFocus, paint } from './paint';
import { byId } from './plan';
import {
  anew, brokenLink, byLink, canStore, commit, copiedFrom, deletedName, deviceLang, englishName, goneLink, keptName, langKey, linkNote, keepShared, linkShown, noteSaid, onScreen, openId, openSetup,
  otherStart, ownLink, page, persist, saveLang, saveNow, see, setAskFresh, setDrafts, setFirstVisit, setLangSeen, setPendingCopy, setState, setStore, setupNames, sharedPending, slot, speciesName, state, store,
} from './session';
import { carryFresh, readStore } from './setupStore';
import {
  addSetup, addSetups, autoName, byId as setupById, canonical, cleanName, deleteSetup, followName, MAX_NAME, MAX_SETUPS, ofKind, renameSetup, uniqueName, type Incoming, type Setup,
  type Store,
} from './setups';
import { describeStarts, readStarts } from './starts';
import { ALL_DAYS, allPart, blankTarget, keepsStars, migrate, withStars, type State } from './state';
import { stayPut } from './stay';
import { showUndo, tell, withUndo } from './undo';

/** The setups line (a picker with 2 or more), and the note about a shared link.
 * Drawn again by itself too, a moment after a change, once that is saved: a link's settings become a setup, and the note above the cards is another one. */
export const renderSetupBar = () => stayPut(drawSetupBar);
function drawSetupBar() {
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
      <div class="row">${full ? copyLink : '<button type="button" id="shared-keep" class="ghost">Add to my setups</button>'}<button type="button" id="shared-back" class="ghost">Back to my settings</button></div></div>`;
  } else if (about && !keptName) {
    note = `<div class="shared-note" role="region" aria-label="Settings from a link"><p><b>You opened settings from a link.</b> They are saved on this device.</p>${about}
      <div class="row"><button type="button" id="shared-rename" class="ghost">Rename</button><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (linkNote && !keptName && byLink) {
    note = `<div class="shared-note" role="region" aria-label="Settings from a link"><p>Opened from a shared link, and saved on this device.</p>
      <div class="row"><button type="button" id="shared-rename" class="ghost">Rename</button><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (deletedName) {
    note = `<div class="shared-note" role="region" aria-label="Deleted setup"><p><b>“${esc(deletedName)}” was deleted in another tab.</b> Its settings are still here${full ? `, but not saved.${noRoom}` : '; any change saves them again.'}</p>
      <div class="row">${full ? copyLink : '<button type="button" id="deleted-keep" class="ghost">Keep it</button>'}${store?.setups.length ? `<button type="button" id="deleted-open" class="ghost">Open “${esc(setupById(store, store.current)?.name ?? '')}”</button>` : ''}</div></div>`;
  } else if (brokenLink) {
    note = `<div class="shared-note" role="region" aria-label="Link not read"><p><b>This link couldn't be read.</b> It may have been cut off when it was copied. Showing your own settings instead.</p>
      <div class="row"><button type="button" id="link-close" class="ghost">Close</button></div></div>`;
  } else if (keptName) {
    note = `<div class="shared-note" role="region" aria-label="Shared settings"><p>Saved as a new setup, <b>${esc(keptName)}</b>. Your other setups are unchanged.</p>${about}
      <div class="row"><button type="button" id="shared-rename" class="ghost">Rename</button><button type="button" id="shared-close" class="ghost">Close</button></div></div>`;
  }
  const current = store && setupById(store, openId);
  const cur = !sharedPending && current ? current : null, several = count > 1, kind = ofKind(store?.setups ?? [], !!state.all);
  // Which kind it is: the switch above, which is always there and in the same place.
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name=kind]')) r.checked = (r.value === 'all') === !!state.all;
  $('#kind-hint').textContent = state.all ? 'For clearing out recent catches of any species.' : 'For a few species, each with its own rules.';
  const nameHtml = cur ? `<label>Name<input id="setup-name" data-id="${esc(openId)}" value="${esc(cur.name)}" maxlength="${MAX_NAME}" autocomplete="off" spellcheck="false"></label>
      <p class="hint">${copiedFrom ? `A copy of “${esc(copiedFrom)}”: change anything here, and that one stays as it was. ` : ''}${state.all ? 'Named “All species”' : 'Named after its species'} until you type a name; clear it to go back.</p>` : '';
  const picker = `${cur && kind.length > 1 ? `<div class="setup-pick"><label for="setup-pick">Setup</label><select id="setup-pick">${kind.map((x) => `<option value="${esc(x.id)}"${x.id === openId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
    <details id="setup-manage"><summary>${several ? 'Manage or share setups' : 'Save or share this setup'}</summary>
      ${nameHtml}
      ${setupActionsHtml()}
      <details class="open-link"><summary>Add from a link</summary>
        <p class="hint">Paste a link to one setup or several, or the whole message it came in.${installed() ? " Opened from a home screen icon, this app can't open links itself." : ''}</p>
        <div class="row"><textarea id="link-in" rows="2" placeholder="https://…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Link to one setup or several"></textarea><button type="button" id="link-open" class="ghost">Open</button></div>
        <p class="warn" id="link-err" hidden>That isn't a link to an IV Sieve setup. Copy the whole link and try again.</p>
      </details>
      <p class="meta">Setups are saved in this browser on this device only. A link keeps a backup.</p>
    </details>
    ${canStore ? '' : '<p class="warn">This browser isn\'t saving settings (private browsing, or storage is blocked). Copy a link to this setup to keep it.</p>'}`;
  keepingFocus(() => { paint(bar, note + picker); bar.hidden = false; });
}

/** What can be done with setups, in three groups: this one, links, and adding (from a link comes right after). */
function setupActionsHtml(): string {
  const full = (store?.setups.length ?? 0) >= MAX_SETUPS, several = (store?.setups.length ?? 0) > 1;
  // The last one of its kind is cleared, not deleted: the switch at the top would only start another.
  const last = ofKind(store?.setups ?? [], !!state.all).length < 2, clears = last && !sharedPending && !deletedName;
  const own = readStarts();
  return `<div class="setup-actions">
    <div><div class="row"><button type="button" id="setup-save" class="ghost"${full ? ' disabled' : ''}>Duplicate</button>${clears ? '<button type="button" id="setup-clear" class="ghost">Clear</button>' : onScreen() && !last ? '<button type="button" id="setup-delete" class="ghost">Delete</button>' : ''}</div>
      <p class="hint">${full ? `You have ${MAX_SETUPS} setups. Delete one to add another.` : `Duplicate makes a copy and opens it; this one stays as it is.${several ? '' : ` Keep several, for example one per event or cup, and switch between them here.${state.all ? '' : " Leagues you play with the same species, or with evolutions of the same Pokémon, belong in one setup: its strings would transfer the keepers of any it doesn't list."}`}`}</p>${clears ? `<p class="hint">Clear ${state.all ? 'goes back to the rules a new setup starts with, without your exceptions' : 'takes out every species and goes back to what a new setup keeps'}. You can undo it.</p>` : ''}</div>
    <div><h3 class="group">Share or back up</h3>
      <div class="row"><button type="button" id="share" class="ghost">Copy link to this setup</button>${several ? '<button type="button" id="bulk-copy" class="ghost">Copy link to several</button>' : ''}</div>
      <details class="link-about"><summary>What a link holds, and what someone sees</summary>
        <p class="hint">${several ? 'A link to one setup or several is a copy of them as they are now. If you change one later, share a new link. Nothing anyone does with your link changes your setups.' : 'A link is a copy of your setup as it is now. If you change your setup later, share a new link. Nothing anyone does with your link changes your setup.'}</p>
        <p class="hint">A link holds the ${state.all ? 'settings, exceptions' : 'species, options'} and game language, but not your word checks or the paste length. ${several ? 'A link to several has their names too; a link to one leaves its name out.' : "The setup's name stays out of it too."}</p>
        <p class="hint">Someone new gets it as their setup, with your game language. Anyone else sees it unsaved, in their own language, and it becomes a new setup when they change it, or add it under a name they choose.${several ? ' With a link to several, they choose which to add, and can rename each.' : ''} "Never powered up" is turned off, and any protection or word the link changes is listed. Strings in another language appear only after that device checks their words.</p></details></div>
    <div><h3 class="group">Add a setup</h3>
      <div class="row"><button type="button" id="setup-new" class="ghost"${full ? ' disabled' : ''}>Start a blank one</button></div>${own ? `
      <p class="hint">A blank setup starts with your defaults for What to keep (${esc(describeStarts(own))}).</p>` : ''}</div>
  </div>`;
}

/** Species from a link that aren't in the data here, while their cards are still on the list. */
function unknownSpecies(): string[] {
  const k = state.targets.filter((t) => t.species && !byId.has(t.species)).length;
  return k ? [`${k === 1 ? 'One species in this link isn\'t' : `${k} species in this link aren't`} in our data, so ${k === 1 ? 'its card is' : 'their cards are'} blank. Ask whoever shared it which ${k === 1 ? 'one it is' : 'ones they are'}.`] : [];
}

/** Running from a home screen icon, without an address bar to paste a link into. */
function installed(): boolean {
  try { return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; }
}

export function newSetup(copy: boolean) {
  saveNow();
  if (!store) persist(); // the settings so far become the first setup
  if (!store || store.setups.length >= MAX_SETUPS) return;
  // The first setup is still called "My setup" (from before names followed the species): name it first, so the two
  // are told apart by what they hold, not "My setup" and a copy named after the same species.
  const cur = onScreen();
  if (cur) { const nm = followName(cur, cur.state, cur.state, speciesName, setupNames().filter((x) => x !== cur.name), englishName); if (nm !== cur.name) commit((latest) => renameSetup(latest, openId, nm)); }
  const st = copy ? migrate(state) : blank(!!state.all);
  const name = copy || st.all ? autoName(st, speciesName, setupNames()) : uniqueName('New setup', setupNames());
  setPendingCopy(copy ? onScreen()?.name ?? '' : '');
  let id = '';
  commit((latest) => { if (latest.setups.length >= MAX_SETUPS) return latest; const added = addSetup(latest, st, name); id = added.id; return added.store; });
  if (!id) return page.renderSetups(); // another tab filled the list meanwhile
  carryFresh(slot(), id); // said once, about these catches: a copy doesn't make it last longer
  openSetup(id, true);
  const manage = document.getElementById('setup-manage') as HTMLDetailsElement | null;
  if (manage) manage.open = copy;
  const now = setupById(store, id)?.name ?? name;
  if (copy) { // it has its species: what tells it from the first is its name
    const nameBox = document.getElementById('setup-name') as HTMLInputElement | null;
    nameBox?.focus(); nameBox?.select();
    return announce(`Saved as a new setup, ${now}. Type a name to rename it.`);
  }
  if (st.all) { focusQuietly(document.getElementById('pvp-h')); return announce(`Started a new setup, ${now}.`); }
  document.getElementById('sp-0')?.focus(); // a blank one needs a species, and is named after it
  announce(`Started a new setup, ${now}. Type the species you're sorting for.`);
}

/** What a setup for all species starts from: what the player keeps in new setups, and catches of the last month. Their "3 stars or
 * better" becomes the choice this kind has for it. */
function anewForAll(): State {
  const st = anew(), stars = keepsStars(st.extraGuards);
  return migrate({ ...st, targets: [], catchDays: ALL_DAYS, extraGuards: withStars(st.extraGuards, false), all: { ...allPart(), ...(stars ? { raid: 'all' as const } : {}) } });
}
/** A setup with nothing in it yet. The game language and paste limit describe the player, not the setup. */
const blank = (all: boolean): State => ({ ...(all ? anewForAll() : { ...anew(), targets: [blankTarget()] }), ...myLang(), maxLen: state.maxLen });

/** "Clear", in place of Delete while a setup is the only one of its kind: it becomes what a new one is, and keeps the name the player gave it. */
export function clearOpenSetup() {
  flushRename();
  const next = blank(!!state.all), own = readStarts();
  if (canonical(next) === canonical(state)) return tell('This setup is already as a new one starts.');
  withUndo(`Setup cleared. ${own ? `It starts with your defaults for What to keep (${describeStarts(own)}).` : 'Every default protection is on.'}`, () => {
    setState(next); noteSaid(); setAskFresh(false); setDrafts({}); setFirstVisit(false);
  });
}
/** The kind tapped last: on a slow connection the player can tap back before the other one is there. */
let wanted = false;
/** The switch at the top: opens the setup of the other kind that was open last, or starts one. Nothing is turned into the other kind. */
export function switchKind(all: boolean) {
  wanted = all;
  const back = () => renderSetupBar(); // the switch shows what is on screen
  if (all === !!state.all) return back();
  if (all && !forAll) {
    $('#kind-hint').textContent = 'Loading…';
    return void loadAll().then(() => { if (wanted === all) switchKind(all); }, () => { back(); page.noPart(); });
  }
  flushRename(); saveNow();
  if (!store && !sharedPending) { otherStart(all); return announce(all ? 'All species.' : 'Species you pick, with an example to start from.'); }
  if (!store) return back();
  if (!sharedPending && !deletedName) noteKind(!!state.all, openId);
  const list = ofKind(store.setups, all), was = lastOfKind()[all ? 'all' : 'picked'], to = list.find((x) => x.id === was) ?? list[list.length - 1];
  const said = all ? 'All species' : 'Species you pick';
  if (to) { openSetup(to.id, true); return announce(`${said}: ${to.name} is open.`); }
  const st = blank(all);
  let id = '';
  commit((latest) => { if (latest.setups.length >= MAX_SETUPS) return latest; const added = addSetup(latest, st, all ? autoName(st, speciesName, setupNames()) : uniqueName('New setup', setupNames())); id = added.id; return added.store; });
  if (!id) { back(); return tell(`You have ${MAX_SETUPS} setups, the most this page keeps. Delete one to start another.`); }
  openSetup(id, true);
  announce(`${said}: started a new setup.`);
}

export let renameTimer = 0;
export function flushRename(leaving = false) {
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
  page.renderSetups();
}

/** Adds setups from a link beside the ones here, and opens the first. lang: the link's game language, if the player took it. */
export function addSent(list: Incoming[], lang: Pick<State, 'lang' | 'words'> | null) {
  if (list[0]?.state.all && !forAll) return void loadAll().then(() => addSent(list, lang), () => page.noPart());
  flushRename(); saveNow();
  const before = readStore() ?? store, was = openId, langBefore = lang ? { ...deviceLang() } : null;
  const other = !!lang && lang.lang !== state.lang;
  if (other) { leavingLang(); setLangNote(''); setNamesWait(false); }
  if (lang) { setWords(lang.lang, lang.words); saveLang(); }
  let added: Setup[] = [];
  // In a language just switched to, whose names aren't here yet, species have their English names until they are.
  const add = (now: Store | null) => { const r = addSetups(now, list, other ? englishName : speciesName); added = r.added; return r.store; };
  if (before) commit((now) => add(now)!); else { setStore(add(null)); commit((now) => now); }
  if (!added.length) { page.refresh(true); return tell(`Nothing was added: you have ${MAX_SETUPS} setups, the most this page keeps.`); }
  // Settings on screen that aren't saved as a setup stay there: opening another would lose them.
  const stays = sharedPending || !!deletedName;
  if (stays) { page.renderSetups(); page.refresh(true); } else openSetup(added[0].id, true);
  const left = list.length - added.length;
  showUndo(`Added ${added.length === 1 ? `“${added[0].name}”` : `${added.length} setups`}${left ? `; ${left} didn't fit` : ''}.${stays ? ' Add or leave the settings on screen to get to your setups.' : added.length > 1 ? ' Switch between them in the Setup list at the top.' : ''}${canStore ? '' : NOT_SAVING}`, { kind: 'added', setups: added, before, open: was, lang: langBefore });
}
const NOT_SAVING = " This browser isn't saving them.";

/** Adds the settings a link put on screen, under the name the player gave them ('' for their species). Undo brings the link back. */
export function addShown(name: string) {
  const before = readStore() ?? store, link = linkShown(), kept = keepShared(name);
  if (kept) showUndo(`Added “${kept.name}”.${canStore ? '' : NOT_SAVING}`, { kind: 'added', setups: [kept], before, open: link.open, lang: null, link });
}

export function deleteOpenSetup() {
  if (!store) return;
  const r = deleteSetup(readStore() ?? store, openId);
  if (!r) return;
  // The next one of the same kind, if there is one: the switch at the top stays as it is.
  const same = ofKind(r.store.setups, !!r.removed.state.all), next = same.find((x) => x.id === r.store.current) ?? same[same.length - 1];
  const to = next?.id ?? r.store.current, gone = openId;
  // The part for all species comes first: opened only once it is there, the next one would take the Undo away.
  if (setupById(r.store, to)?.state.all && !forAll) return void loadAll().then(() => { if (openId === gone) deleteOpenSetup(); }, () => page.noPart());
  commit(() => r.store);
  openSetup(to, true);
  showUndo(`Deleted ${r.removed.name}.`, { kind: 'delete', removed: r.removed, index: r.index });
}

/* ---------- a link's game language ---------- */
/** Set while the player is asked to confirm that a link's word fixes replace their own (which can't be brought back). */
let confirmReplace = false;
/** The device's own fixes for a link's language, from before switching to it, so switching back restores them. */
export let fixesBefore: Record<string, string> | null = null;
function replaceAsk(): string {
  const c = linkNote!.lang!, lost = fixesLost();
  return `<div class="replace-ask" role="group" aria-label="Replace your word fixes?"><p class="warn">This replaces your own word ${lost.length === 1 ? 'fix' : 'fixes'} for ${esc(langName(c.link.lang))}:</p>
    <ul class="tight">${lost.map(([w, mine, theirs]) => `<li>${esc(meaningOf(w))}: yours <code translate="no">${esc(mine)}</code>, the link's <code translate="no">${esc(theirs)}</code></li>`).join('')}</ul>
    <p class="hint">You can switch back, or go back to your settings, until you leave this note. Then yours can't be brought back.</p>
    <div class="row"><button type="button" id="link-replace-yes" class="ghost">Replace my fixes</button><button type="button" id="link-replace-no" class="ghost">Keep mine</button></div></div>`;
}

/** Back to the player's own game language and fixes, if they had switched to a link's (and its saved fixes back). */
export function restoreOwnLang() {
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
export function followChoice() {
  const c = linkNote?.lang;
  if (!c || langKey(state) === langKey(c.using === 'link' ? c.link : c.own)) return;
  if (c.using === 'link' && state.lang === c.link.lang) return; // its language still, with a word fixed since: "Switch back" stays
  const now = { lang: state.lang, words: { ...state.words } };
  if (c.using === 'link' && fixesBefore && c.link.lang !== c.own.lang) {
    writeDeviceLang({ ...now, chosen: true, fixes: { [c.link.lang]: fixesBefore } });
    setLangSeen(langKey(state));
  }
  fixesBefore = null; confirmReplace = false;
  c.own = now; c.using = 'own'; c.guess = false;
  if (langKey(c.link) === langKey(now)) linkNote!.lang = undefined; // the same as the link's: nothing to choose
}

/** The player's own word fixes that switching to a link's words would replace, as [word, theirs, the link's]. */
export function fixesLost(): [string, string, string][] {
  const c = linkNote?.lang;
  if (!c || c.using === 'link') return [];
  const mine = c.link.lang === c.own.lang ? c.own.words : readDeviceLang()?.fixes?.[c.link.lang] ?? {};
  const base = LANGUAGES[c.link.lang]?.terms ?? {};
  return Object.entries(mine).filter(([w, v]) => v !== base[w] && (c.link.words[w] ?? base[w]) !== v).map(([w, v]) => [w, v, c.link.words[w] ?? base[w] ?? '']);
}

export function setRenameTimer(v: typeof renameTimer) { renameTimer = v; }
export function setConfirmReplace(v: typeof confirmReplace) { confirmReplace = v; }
export function setFixesBefore(v: typeof fixesBefore) { fixesBefore = v; }
