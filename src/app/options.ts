/* The options: which catches to sort, what to keep, and this device's own. */
import { listNames } from './cardText';
import { SHADOW_CHOICES } from './cardView';
import { $, asIs, check, esc, markField, opt } from './dom';
import { extraProblem } from './fields';
import { langNow, shownTerm } from './gameLang';
import { wordsFor } from './i18n';
import { forAll } from './kind';
import { langHtml } from './langView';
import { KEEPS, lowerFirst } from './linkSafety';
import { n } from './num';
import { paint } from './paint';
import { byId, hasMega } from './plan';
import { askFresh, askWhy, page, sharedPending, state } from './session';
import { describeStarts, offHere, readStarts, sameStarts, startsOf } from './starts';
import {
  ageTerm, ANDROID_SAFE, BUILT, example, GUARD_LABELS, keepsStars, LEN_PRESETS, MAX_LEN, MIN_LEN, OPTIONAL_GUARDS, shadowsOf, SPECIAL_LABELS, typedTerms, withStars, type State,
} from './state';
import { themeNow, THEMES } from './theme';

/* ---------- fields the page can't read right now (the strings wait for them) ---------- */
export let daysBad = false;
export let maxBad = false;
export let extraBad = false;

/* ---------- which catches ---------- */
export function renderSession(fresh = false) {
  paint($('#session'), `<h2 class="h-small" id="session-h">Which catches are you sorting?</h2>
  <div class="grid">
    <label>Caught within (days)<input id="o-days" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Any time" value="${esc(String(state.catchDays || ''))}"></label>
  </div>
  <p class="hint" id="o-days-hint">${daysHint()}</p>
  ${state.all ? forAll?.daysHtml() ?? '' : `${askFresh && state.catchDays ? `<p class="warn" id="ask-fresh">${freshAsk()} If that is true of all the ones you're sorting now, tick it again.</p>` : ''}
  ${check('id="o-fresh"', state.fresh, `None of them have been powered up (${state.catchDays ? 'sharper strings' : 'needs a day count above'})`, state.catchDays ? '' : ' disabled')}
  <p class="hint">Don't tick this if any Pokémon from that period were powered up, by you or by a trade partner before trading.</p>
  <details class="why"><summary>Why it helps</summary><p class="hint">Catches arrive at whole levels 1 to 35, so if none were powered up, the strings can use CP and HP more aggressively. Mighty Pokémon from GO Wild Area events arrive at up to level 45, and the strings allow for that.</p></details>`}
  <label class="apart">Shadow Pokémon<select id="o-shadows">${SHADOW_CHOICES.map(([v, l]) => opt(v, l, shadowsOf(state))).join('')}</select></label>`, fresh);
}

export const daysText = () => (state.catchDays === 1 ? '24 hours' : `${esc(n(state.catchDays))} days`);
const daysHint = () => state.catchDays
  ? `Adds <code translate="no">${esc(shownTerm(ageTerm(state.catchDays)!))}</code>: caught in the last ${daysText()}.`
  : 'Leave blank to include Pokémon of any age. 1 means the last 24 hours.';

export const freshAsk = () => (askWhy === 'fewer' ? 'You said none had been powered up before you let these strings select more Pokémon.' : 'Last time, you said none of your catches had been powered up.');
/** "Never powered up" as ticked before the days were cleared, to put back when they're entered again in the same settings. */
let freshBefore: { st: State; on: boolean } | null = null;
/** The one way the days change. Clearing them and entering them again puts back the player's tick from before. */
export function setDays(days: number) {
  const had = state.catchDays > 0, ticked = state.fresh;
  state.catchDays = days;
  if (!days) state.fresh = false;
  if (had && !days) freshBefore = { st: state, on: ticked }; else if (!had && days) state.fresh = freshBefore?.st === state && freshBefore.on;
}

/* ---------- what to keep, and this device ---------- */
export function renderOpts(fresh = false) {
  const stars = keepsStars(state.extraGuards), typed = typedTerms(state.extraGuards);
  const canaryNow = canaryTerms();
  const choice = lenChoice();
  const len = esc(n(state.maxLen));
  const guard = ([term, label]: [string, string]) => check(`data-guard="${esc(term)}"`, !state.guardsOff.includes(term), esc(label));
  // It opens by itself only for what the player may not expect: something usually kept that is off, or terms of their own.
  paint($('#keep'), `<details class="guards-box"${offHere(state).unexpected.length || typed ? ' open' : ''}><summary><h2 class="h-small" id="keep-h">What to keep</h2><span class="meta" id="g-count">${guardCount()}</span></summary>
    <p class="hint">${state.all ? 'For every species, beside its PvP keepers.' : 'For every species here, beside the best for its leagues.'}</p>
    ${state.all ? forAll?.keepHtml() ?? '' : ''}
    <h3 class="group">By IVs</h3>
    <div class="grid guards">
      ${check('id="o-hundo"', state.keepHundo, 'Hundos (15/15/15)')}
      ${check('id="o-func"', state.keepFunctional, 'Functional hundos')}
      ${check('id="o-nundo"', state.keepNundo, 'Nundos (0/0/0)')}
      ${state.all && !stars ? '' : check('data-stars="1"', stars, STARS_LABEL)}
    </div>
    <p class="hint">A functional hundo is 15/15/14 (or lower HP) with exactly the same stats as a hundo at level 50 or 51, because HP rounds down.</p>
    <h3 class="group">Rare or special</h3>
    <div class="grid guards">${GUARD_LABELS.filter(([t]) => !MARKED.includes(t)).map(guard).join('')}</div>
    ${state.all ? '<p class="hint">XXL also keeps every Super Size Pumpkaboo and Gourgeist, as they are always XXL. Turn it off to sort them.</p>' : !state.guardsOff.includes('!xxl') && state.targets.some((t) => byId.get(t.species)?.sizes?.includes('xxl')) ? '<p class="hint">XXL doesn\'t protect the Super Size ones you picked: all of them are XXL.</p>' : ''}
    <p class="hint" id="shadow-hint"${state.guardsOff.includes('!shadow') ? '' : ' hidden'}>With Shadow off, Shadow Pokémon are judged by the IVs they have now, not the +2 to each they would get from purifying.</p>
    <h3 class="group">Ones you marked or put work into</h3>
    <div class="grid guards">${GUARD_LABELS.filter(([t]) => MARKED.includes(t)).map(guard).join('')}${OPTIONAL_GUARDS.map(([term, label]) => check(`data-guard-on="${esc(term)}"`, state.guardsOn.includes(term), esc(label))).join('')}</div>
    ${state.guardsOn.includes(BUILT) ? '<p class="hint">Near a CP cap goes by CP alone, so it also keeps ones that just happened to be caught there.</p>' : ''}
    ${!state.guardsOff.includes('mega0') && hasMega(state) ? '<p class="hint">Turn off Mega Evolved only if you mean to sort ones you have already Mega Evolved. The game remembers it for good.</p>' : ''}
    <label class="apart"><span>Other search terms to exclude, separated by &amp; (for example <span translate="no">!hatched</span>)</span><input id="o-extra" value="${esc(typed)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    ${startsHtml()}
    ${state.targets.length > 1 && !state.all ? `<div class="grid apart">
      <label>With several species, prefer<select id="o-prefer">${opt('pastes', 'Fewest pastes', state.prefer)}${opt('left', 'Fewest left to check', state.prefer)}</select></label>
    </div>
    <p class="hint">"Fewest left to check" can take more pastes, each with room for sharper CP and HP filters.</p>` : ''}
  </details>`, fresh);
  paint($('#opts'), `<h2 id="opts-h">This device</h2>
  <p class="hint">For every setup in this browser.</p>
  ${langHtml()}
  <h3>Paste length</h3>
  <div class="grid stack">
    <label>Characters per paste<select id="o-len">
      ${opt(String(ANDROID_SAFE), '5,000 (works in the Android app)', choice)}${opt('10000', '10,000 (test your device first)', choice)}${opt('20000', '20,000 (test your device first)', choice)}${opt('30000', '30,000 (all species in one paste)', choice)}${opt('50000', '50,000 (fewer left to check)', choice)}${opt('100000', '100,000 (fewest left, but slowest)', choice)}${opt('custom', 'Custom…', choice)}
    </select></label>
    ${choice === 'custom' ? `<label>Custom limit<input id="o-max" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(String(state.maxLen))}" title="${n(MIN_LEN)} to ${n(MAX_LEN)} characters"></label>` : ''}
  </div>
  <p class="hint">Pokémon GO on Android keeps up to 5,000 characters of a pasted search and cuts the rest without warning. iPhones and iPads may take far more, enough for all species in one paste: run the paste test before relying on it. The longer it is, the fewer are left to check, but the game takes longer to paste it and search. Have both an iPad and an Android phone? <a href="/guides/search-string-too-long#ipad-to-android">Save long strings on the iPad</a> and run them on the phone.</p>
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

export const STARS_LABEL = '3 stars or better';
/** Protections for what the player did to a Pokémon. Any other is listed under "Rare or special", so a new one always shows. */
const MARKED = ['!favorite', '!#', '!hypertraining', 'buddy0', '!candyxl', '@3move', 'mega0'];
/** What the choices under What to keep add up to, naming what is off: "18 on" alone read as everything being covered. */
function guardCount(): string {
  const short = (l: string) => lowerFirst(l.replace(/ \(.*\)$/, ''));
  const off = [...GUARD_LABELS.filter(([g]) => state.guardsOff.includes(g)).map(([, l]) => short(l)), ...KEEPS.filter(([k]) => !state[k]).map(([, l]) => short(l)),
    ...OPTIONAL_GUARDS.filter(([g]) => !state.guardsOn.includes(g)).map(([, l]) => short(l)), ...(keepsStars(state.extraGuards) || state.all ? [] : [STARS_LABEL]),
    ...SPECIAL_LABELS.filter(([k]) => state.all?.sort.includes(k)).map(([, l]) => l)];
  const all = GUARD_LABELS.length + KEEPS.length + OPTIONAL_GUARDS.length + (state.all ? SPECIAL_LABELS.length + (keepsStars(state.extraGuards) ? 1 : 0) : 1);
  return `${all - off.length} on${off.length ? `, ${off.length} off: ${off.length > 4 ? `${off.slice(0, 3).join(', ')} and ${off.length - 3} more` : listNames(off)}` : ''}`;
}

/** Under What to keep: makes the choices there what new setups on this device start with, and takes that back. Nothing is said
 * while they are the site's defaults, nor over settings from a link the player hasn't kept: those are someone else's choices. */
function startsHtml(): string {
  const own = readStarts(), here = startsOf(state), same = sameStarts(here, own ?? example());
  if (sharedPending || (!own && same)) return '';
  const button = (id: string, label: string) => `<button type="button" class="link" id="${id}">${label}</button>`;
  // What would be saved is named first: one of these may have been switched off for one batch only.
  const save = same || sameStarts(here, example()) ? '' : `${button('starts-save', 'Use these choices for new setups')} (${describeStarts(here, asIs)})`;
  const now = own ? `New setups on this device start with ${same ? 'these choices' : `other choices (${describeStarts(own, asIs)})`}. ` : '';
  return `<p class="hint" id="starts" tabindex="-1">${now}${save}${own ? `${save ? ' · ' : ''}${button('starts-clear', "Use the site's defaults for new setups")}` : ''}</p>`;
}

/** Custom… picked, before a number is typed: the limit stays as it was until then. */
export let lenCustom = false;
function lenChoice(): string { return !lenCustom && (LEN_PRESETS as readonly number[]).includes(state.maxLen) ? String(state.maxLen) : 'custom'; }
/** The two words the paste test is written with, in the game's language. */
export const canaryTerms = (): [cp: string, hp: string] => { const w = wordsFor(langNow(), state.words); return [w.cp, w.hp]; };
/** The one way extra search terms change, typed or by a button: what can't be kept is marked in its field, never cut. */
export function takeExtra(el: HTMLInputElement, stars = keepsStars(state.extraGuards)) {
  const all = stars ? withStars(el.value, true) : el.value;
  extraBad = markField(el, extraProblem(all), true);
  if (!extraBad) state.extraGuards = all;
}

/** "Keep 3 stars and better", from any of its checkboxes. The field for other terms never shows the two it stands for. */
export function setStars(on: boolean) {
  const all = withStars(state.extraGuards, on);
  state.extraGuards = all;
  const el = $<HTMLInputElement>('#o-extra');
  if (!extraBad) el.value = typedTerms(all);
  page.refresh(true);
}

export function setExtra(terms: string[]) {
  const el = $<HTMLInputElement>('#o-extra'), all = terms.join('&');
  el.value = typedTerms(all);
  takeExtra(el, keepsStars(all)); // the field never shows those two, so what it says of them comes from here
  page.refresh(true);
  if (extraBad) { const more = el.closest('details'); if (more) more.open = true; el.focus(); }
}

export function setDaysBad(v: typeof daysBad) { daysBad = v; }
export function setMaxBad(v: typeof maxBad) { maxBad = v; }
export function setExtraBad(v: typeof extraBad) { extraBad = v; }
export function setLenCustom(v: typeof lenCustom) { lenCustom = v; }
export function setFreshBefore(v: typeof freshBefore) { freshBefore = v; }
