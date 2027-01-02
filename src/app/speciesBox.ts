/* The box a species is typed in: its suggestions (an ARIA combobox with a listbox popup), and what a name typed there does. */
import { bothNames, displayName, type SpeciesRow } from '../data';
import { nameNow, setNote, showCard, typedShadow } from './cardView';
import { setSpecies } from './cards';
import { announce, esc, forKeyboard, selectSoon } from './dom';
import { langNow, namesWait } from './gameLang';
import { langName, phoneLang } from './i18n';
import { byId, CONFIDENT, findSpecies, searchScored, splitShadow } from './plan';
import { paint } from './paint';
import { page, setFirstVisit, state } from './session';
import type { Target } from './state';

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

/** What was last made of the text in a species box: the end of a word that changes nothing since must not bring a closed list back. */
const readAs = new WeakMap<HTMLInputElement, string>();
export const isRead = (el: HTMLInputElement) => readAs.get(el) === el.value;
/** Japanese, Chinese or Korean, including the wide letters typed on the way to it. */
const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\uff00-\uffef]/u;
/**
 * Whether what is in a species box is only on the way to a word, so nothing should be made of it yet. Many Android keyboards (Samsung's, SwiftKey)
 * say of every English word that it is being composed, until the space after it: those are read letter by letter like any other.
 */
export function midWord(el: HTMLInputElement, composing: boolean): boolean {
  const wait = composing && (EAST_ASIAN.test(el.value) || /^(japanese|chinese)/.test(langNow())); // there, Latin letters are on the way to others too
  if (wait) closeSuggestions(el); // its list is for what was there before
  return wait;
}

/** said: whether screen readers are told. They would read it in place of the box's own name when the box is only being arrived at. */
function setActive(el: HTMLInputElement, active: number, said = true) {
  const st = suggestions.get(el);
  if (!st) return;
  st.active = active;
  const ul = listOf(el);
  ul.querySelectorAll('[role=option]').forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
  const li = active >= 0 ? (ul.children[active] as HTMLElement | undefined) : undefined;
  li?.scrollIntoView?.({ block: 'nearest' });
  if (li && said) el.setAttribute('aria-activedescendant', li.id);
  else el.removeAttribute('aria-activedescendant');
}

const lookNote = (el: HTMLInputElement, text: string) => paint(el.closest('.look')!.querySelector('[data-shint]')!, text);
export function showSuggestions(el: HTMLInputElement, said = true) {
  const t = state.targets[+el.dataset.t!], looks = el.dataset.look !== undefined;
  // A box on no card has a place for it too, but no settings to keep it with.
  const note = (text: string, warn = false) => { if (looks) lookNote(el, text); else setNote(t, text, warn); };
  const typed = el.value.trim();
  readAs.set(el, el.value);
  const scored = searchScored(typed), list = scored.map((x) => x.s);
  if (!typed || !list.length) {
    closeSuggestions(el);
    // Its language's names aren't here yet: that says nothing about the spelling.
    if (namesWait && typed.length >= 2) { if (!looks) typedFor = { t, typed }; return note(namesMissing(typed, langNow()), true); }
    const several = typed.split(/[,;、，/]+/).filter((x) => findSpecies(x)).length > 1;
    const say = several ? `One species at a time${looks ? '' : ': pick the first, then use “Add another species” for the next'}.` : typed.length >= 2 ? `Nothing matches "${esc(typed)}". Check the spelling, or try fewer letters. A Pokémon or Mega announced but not out may not be in our data yet. Names follow your game language, under This device.` : '';
    const phone = phoneLang(navigator.language ?? '');
    return note(say + (!several && !looks && typed.length >= 2 && langNow() === 'english' && phone ? ` <button type="button" class="ghost small" data-use-lang="${phone}">My game is in ${esc(langName(phone))}</button>` : ''));
  }
  // Enter picks only a close match: letters that merely appear in order ("Ditto" in "Diglett") are offered, not chosen.
  const sure = scored[0].score <= CONFIDENT;
  note(sure ? '' : `No close match for "${esc(typed)}". Tap a suggestion, or keep typing.`);
  const ul = listOf(el);
  const exact = findSpecies(typed);
  // Highlight the closest match, so Enter picks it. Typed text is matched loosely; it is not shown as HTML.
  ul.innerHTML = list.map((s, j) => `<li role="option" id="${ul.id}-${j}" data-pick="${j}" aria-selected="false"><span>${esc(bothNames(s))}</span><small>#${s.dex}</small></li>`).join('');
  ul.hidden = false;
  el.setAttribute('aria-expanded', 'true');
  suggestions.set(el, { list, active: -1 });
  setActive(el, exact ? list.indexOf(exact) : sure ? 0 : -1, said);
}

/** The box a species was just picked in, which keeps the focus: tapping it again starts over, as tapping it from elsewhere does. */
let justPicked: HTMLInputElement | null = null;
/** Cards made by one tap on "Sort for all": typing another species in one leaves the rest, which is said there. */
export const madeTogether = new WeakSet<Target>();
/** A box that only looks a species up, on no card: what to do with it. */
let lookedUp: (s: SpeciesRow, el: HTMLInputElement) => void = () => {};
export function onLookUp(f: typeof lookedUp) { lookedUp = f; }
export function pickSpecies(el: HTMLInputElement, s: SpeciesRow, fromList: boolean) {
  if (el.dataset.look !== undefined) {
    if (fromList) { el.value = displayName(s); readAs.set(el, el.value); el.select(); setTimeout(() => { justPicked = el; }); closeSuggestions(el); }
    lookNote(el, '');
    return lookedUp(s, el);
  }
  const i = +el.dataset.t!;
  const t = state.targets[i];
  if (splitShadow(el.value).shadow) typedShadow.add(t); else typedShadow.delete(t);
  if (fromList) { el.value = displayName(s); readAs.set(el, el.value); el.select(); setTimeout(() => { justPicked = el; }); closeSuggestions(el); announce(`${displayName(s)} chosen.${typedShadow.has(t) ? ' Whether to sort Shadow ones is asked below the box.' : ''}`); }
  setFirstVisit(false);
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
  if (el.dataset.look === undefined) page.refresh();
}

/** The species box whose note is being tapped. Safari doesn't say where the focus goes, as it gives buttons none. */
let pressing: HTMLInputElement | null = null;
/** The box whose suggestion is being pressed: if the focus leaves it all the same, the list stays for the tap. */
let picking: HTMLInputElement | null = null;
const boxOf = (ul: Element) => document.querySelector(`[aria-controls="${ul.id}"]`) as HTMLInputElement;
/** Closes a list that stayed open for a tap that never came. */
const closeLeft = () => { for (const el of suggestions.keys()) if (el !== picking && el !== document.activeElement) closeSuggestions(el); };
/** While the page puts focus back after drawing, the species box shouldn't act as if the player had tapped it. */
let restoringFocus = false;
/** What the species boxes listen to: typing in them, their lists, and the note under them. */
export function listenToSpeciesBoxes() {
  document.addEventListener('click', (e) => { if (e.target === justPicked && justPicked) { selectSoon(justPicked); showSuggestions(justPicked); } justPicked = null; }); // selected after the tap has placed the caret (Safari does so last)
  document.addEventListener('keydown', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset?.k !== 'speciesName' || forKeyboard(e)) return;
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
  // A press on a suggestion keeps the focus in the box, so the list doesn't close before the tap lands. For a mouse, pointerdown decides that. On an
  // iPhone or iPad it is the mousedown that Safari sends once the finger is up, whatever was done about pointerdown.
  for (const press of ['pointerdown', 'mousedown']) document.addEventListener(press, (e) => {
    const ul = (e.target as HTMLElement).closest?.('[data-pick]')?.closest('ul');
    if (ul) e.preventDefault();
    picking = ul ? boxOf(ul) : null;
    closeLeft();
  });
  document.addEventListener('pointercancel', () => { picking = null; closeLeft(); });
  document.addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest?.('[data-pick]') as HTMLElement | null;
    if (!li) return;
    picking = null;
    choose(boxOf(li.closest('ul')!), +li.dataset.pick!);
  });
  document.addEventListener('pointerdown', (e) => {
    const note = (e.target as HTMLElement).closest?.('[data-shint] button') ? (e.target as HTMLElement).closest('.card') : null;
    pressing = note?.querySelector<HTMLInputElement>('[data-k=speciesName]') ?? null;
  });
  for (const end of ['click', 'pointercancel']) document.addEventListener(end, () => { pressing = null; });
  document.addEventListener('focusout', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset?.k !== 'speciesName' || picking === el) return;
    closeSuggestions(el);
    if (el.dataset.look !== undefined) return; // on no card: what is under it says to pick a name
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
  // Tapping the species box selects its text, so typing replaces the current name, and shows what its text matches
  // again (a half-typed "azu" left behind gets its suggestions back).
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset?.k === 'speciesName' && !restoringFocus) selectSoon(el, () => { if (document.activeElement === el && el.value.trim()) showSuggestions(el, false); });
  });
}

/* ---------- names that aren't here yet ---------- */
/** A name typed before its language was chosen: read again once that language's names are here. */
export let typedFor: { t: Target; typed: string } | null = null;
/** Keeps a typed name on its card until the game language's names are here (see namesLoaded). False if that card is gone. */
export function lookUpTyped(i: number, typed: string): boolean {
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
export const namesMissing = (typed: string, lang: string) => `The ${esc(langName(lang))} names couldn't load, so "${esc(typed)}" can't be looked up yet. It will be once you're back online, or type the English name.`;

export function setTypedFor(v: typeof typedFor) { typedFor = v; }
export function setRestoringFocus(v: typeof restoringFocus) { restoringFocus = v; }
