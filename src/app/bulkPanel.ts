/* Copying several setups in one link, and adding setups from links, each under a name the player can change first: those of a link
   to several, or the one a link put on screen. Loaded the first time it is needed, so the main script stays
   small. The page hands it the setups and does the saving, through init(). */
import type { SpeciesRow } from '../data';
import { leaguesText, noPvp, RAID_LABELS, rulesText } from './all/text';
import { UnreadError, packSetups, readLinks, type GameLang, type Sent, type Unread } from './bundle';
import { forKeyboard } from './dom';
import { LANGUAGES, langName, langSig, usableLang } from './i18n';
import { KEEPS, langLine, list, lowerFirst, unprotected, wordDiff } from './linkSafety';
import { n } from './num';
import { paint } from './paint';
import { MAX_SETUPS, addSetups, autoName, ownName, placeholder, roomFor, sentKey, cleanName, MAX_NAME, type Incoming, type Setup, type Store } from './setups';
import { GUARD_LABELS, OPTIONAL_GUARDS, SHORT, SPECIAL_LABELS, shadowsOf, typedTerms, type PastedLink, type Rule, type State, type Target } from './state';

/** shown: adding the one setup that a link put on screen, whose game language the page has asked about already. */
type Mode = 'copy' | 'add' | 'shown';
export interface BulkPage {
  store: () => Store | null;
  /** This device's game language, and whether the player chose it. */
  lang: () => GameLang & { chosen: boolean };
  /** The words to use on switching to a language whose link brings no fixes: the player's own for it. */
  wordsFor: (lang: string) => Record<string, string>;
  speciesName: (id: string) => string | undefined;
  englishName: (id: string) => string | undefined;
  /** A species' spreads in a few words, as on its closed card. */
  summary: (t: Target) => string;
  /** The names of a known species and, if its card covers them, of what it evolves from. */
  family: (t: Target) => string[];
  /** Those of the other setups with keepers that this one's strings can select, and of which species. */
  clashes: (st: State, others: { name: string; state: State }[]) => { name: string; species: SpeciesRow[] }[];
  /** The page's address, without settings. */
  address: () => string;
  copy: (text: string, b: HTMLButtonElement, copied: () => void, failed: () => void) => void;
  add: (setups: Incoming[], lang: GameLang | null) => void;
  /** Adds the settings a link put on screen. */
  addShown: (name: string) => void;
  /** added: the page has moved on to the new setups, so the focus is not to be put back. */
  closed: (mode: Mode, added: boolean) => void;
}
let p: BulkPage;
export const init = (page: BulkPage) => { p = page; };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const many = (k: number, one = 'setup', more = `${one}s`) => `${n(k)} ${k === 1 ? one : more}`;

let mode: Mode = 'copy';
let added = false;
/** Each opening's own work: what an earlier one was still reading or packing is dropped. */
let turn = 0;

/** "Azumarill, Medicham, Registeel +2 · Great, Ultra" */
function about(st: State): string {
  if (st.all) {
    const k = st.targets.filter((t) => t.species).length;
    return ['All species', noPvp(st.all) ? 'none kept for PvP' : st.all.leagues.length ? leaguesText(st.all.leagues) : 'limited cups', ...(k ? [many(k, 'exception')] : [])].join(' · ');
  }
  const names = [...new Set(st.targets.map((t) => p.speciesName(t.species)).filter((x): x is string => !!x))];
  const leagues = [...new Set(st.targets.flatMap((t) => t.rules.map((r) => SHORT[r.league])))];
  return names.length ? `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` +${names.length - 4}` : ''} · ${leagues.join(', ')}` : 'No species yet';
}
const LIMITS: [string, keyof Rule, keyof Rule | null][] = [['Attack', 'atkMin', 'atkMax'], ['Defense', 'defMin', 'defMax'], ['HP', 'hpMin', 'hpMax'], ['stat product', 'productMin', null], ['bulk product', 'bulkMin', null]];
/** "Ultra: Attack at most 126, HP 150 to 160": a spread's summary with its stat limits, or what its top list is ranked
 * by. A card's summary leaves those to its fields, which aren't here to look at. */
const spread = (t: Target, r: Rule) => {
  const said = LIMITS.flatMap(([what, from, to]) => { const a = String(r[from]).trim(), b = to ? String(r[to]).trim() : ''; return a && b ? [`${what} ${a} to ${b}`] : a ? [`${what} at least ${a}`] : b ? [`${what} at most ${b}`] : []; });
  const line = p.summary({ ...t, family: true, rules: [r] });
  return r.mode === 'stats' ? line.replace('stat limits', said.join(', ') || 'any IVs') : line.replace(/(top [^ ,]+)( by bulk)?/, `$1 by ${r.rankBy === 'bulk' ? 'bulk' : 'stat'} product`);
};
/** The first few, then how many more: a list cut short must not read as complete. */
const few = (xs: string[]) => list(xs.length > 5 ? [...xs.slice(0, 4), `${xs.length - 4} more`] : xs);
/** What the site protects unless told otherwise, whatever a player chose for their own new setups: the ones players would regret most
 * first, as only a few are named. */
const DEFAULTS = [...new Set(['Favorited', 'Tagged', 'Shiny', 'Hundos', ...[...GUARD_LABELS, ...KEEPS].map(([, label]) => label.replace(/ \(.*\)$/, ''))])];
/** What a setup in a link asks for, to look at before adding it: what it keeps, species alike together, and what it sorts.
 * What it leaves unprotected is said beside it, open or not. */
function seeHtml(st: State): string {
  const cards = new Map<string, [names: string[], earlier: string[]]>();
  for (const t of st.targets) if (t.species) {
    const name = p.speciesName(t.species), before = name ? p.family({ ...t, family: true }).slice(1) : [];
    const asks = [...(t.how ? [t.how === 'leave' ? 'Left alone: never selected' : 'Keeps none for PvP'] : t.rules.map((r) => spread(t, r))), ...(t.stars === undefined ? [] : [t.stars ? '3-star ones kept' : '3-star ones not kept']), before.length && !t.family ? 'Earlier evolutions not sorted: ' : 'Earlier evolutions sorted too: '].join('\n');
    const [names, earlier] = cards.get(asks) ?? cards.set(asks, [[], []]).get(asks)!;
    names.push(name ?? 'Unknown species'); earlier.push(...before);
  }
  const off = unprotected(st), kept = DEFAULTS.filter((x) => !off.includes(x)).map(lowerFirst), own = typedTerms(st.extraGuards), shadows = shadowsOf(st);
  const more = [...OPTIONAL_GUARDS.filter(([g]) => st.guardsOn.includes(g)).map(([, label]) => lowerFirst(label)), ...(own !== st.extraGuards ? ['3 stars or better'] : [])];
  const sorted = st.all ? SPECIAL_LABELS.filter(([k]) => st.all!.sort.includes(k)).map(([, label]) => label) : [];
  const also = [
    ...(st.all ? [rulesText(st.all), st.all.raid === 'none' ? 'Keeps no 3-star ones for raids.' : `3-star ones kept for raids: ${lowerFirst(RAID_LABELS.find(([v]) => v === st.all!.raid)![1])}.`, ...(sorted.length ? [`Sorts these too: ${list(sorted)}.`] : [])] : []),
    `Sorts ${shadows === 'only' ? 'only Shadow Pokémon' : 'Pokémon'} caught ${st.catchDays ? `in the last ${st.catchDays === 1 ? '24 hours' : many(st.catchDays, 'day')}` : 'at any time'}${{ none: ', but no Shadow Pokémon', both: ', Shadow Pokémon included', only: '' }[shadows]}.`,
    ...(kept.length ? [`Protects ${off.length ? 'the rest of ' : ''}the site's defaults: ${few(kept)}.`] : []),
    ...(more.length ? [`Also protects: ${list(more)}.`] : []),
    ...(own.trim() ? [`Custom exclusions: ${own}`] : []),
    ...(st.prefer === 'left' ? ['Prefers fewest left to check.'] : []),
  ];
  return `<details class="bulk-see"${one() ? ' open' : ''}><summary><span><b>Settings:</b> ${esc(about(st))}</span></summary><div>${cards.size ? `<p class="hint">${st.all ? 'Exceptions' : 'Keeps these IVs'}:</p><ul>${[...cards].map(([asks, [names, earlier]]) => `<li><b>${esc(names.join(', '))}</b>${(earlier.length ? asks + few([...new Set(earlier)]) : asks.replace(/\n[^\n]*$/, '')).split('\n').map((x) => `<span class="meta">${esc(x)}</span>`).join('')}</li>`).join('')}</ul>` : ''}${also.map((x) => `<p class="hint">${esc(x)}</p>`).join('')}</div></details>`;
}
/** Kept while the panel is open, as every tick and letter typed draws it again: until the names of species may have changed (follow). */
let seen = new WeakMap<State, string>();
function see(st: State): string {
  const had = seen.get(st) ?? seeHtml(st);
  seen.set(st, had);
  return had;
}
const row = (key: string, on: boolean, name: string, st: State, notes: string[] = [], warns: string[] = [], naming = '') => `<li data-key="${esc(key)}"${naming ? ' class="named"' : ''}>${one() ? '' : `<label class="check"><input type="checkbox" data-bulk="${esc(key)}"${on ? ' checked' : ''}> <span><b>${esc(name)}</b>${mode === 'copy' ? `<span class="meta">${esc(about(st))}</span>` : ''}</span></label>`}${naming}${
  warns.map((x) => (x ? `<p class="warn">${esc(x)}</p>` : '')).join('')}${mode === 'add' ? see(st) : ''}${notes.map((x) => `<p class="hint">${esc(x)}</p>`).join('')}</li>`;
const ticks = (all: number, on: number) => (all > 2 ? `<div class="row"><button type="button" class="ghost small" data-bulk-all="1"${on === all ? ' disabled' : ''}>Tick all</button><button type="button" class="ghost small" data-bulk-all=""${on ? '' : ' disabled'}>Untick all</button></div>` : '');
const page = (title: string, close: string, body: string, foot: string) => `<div class="wp-head"><h2 id="bulk-h">${title}</h2><button type="button" id="bulk-close">${close}</button></div>${body}${foot ? `<div class="bulk-foot">${foot}</div>` : ''}`;

/* ---------- copying ---------- */
/** Setups the player unticked, by id: one another tab adds meanwhile is ticked like the rest. */
let skip = new Set<string>();
/** The link to the ticked setups; '' while it is being made. Made ahead: Safari only lets a tap copy what is ready. */
let link = '', packed = '', said = '', byHand = '', broken = false;
/** Discord's limit without a subscription, the lowest of the places players post. */
const LONG_MESSAGE = 2000;
const setups = () => p.store()?.setups ?? [];
const chosen = () => setups().filter((x) => !skip.has(x.id));
/** One name per line: a setup named after its species has commas in it. */
const message = () => `${many(chosen().length, 'IV Sieve setup')}:\n${chosen().map((x) => `- ${x.name}\n`).join('')}${link}`;

function copyHtml(): string {
  const all = setups(), on = chosen(), long = link ? message().length : 0;
  const size = !on.length ? 'Tick at least one setup.' : broken ? "This browser can't make a link to several setups. Copy a link to each one instead." : !link ? 'Making the link…'
    : `${many(on.length)}, ${n(link.length)} characters${long > LONG_MESSAGE ? `. Too long for one Discord message (${n(LONG_MESSAGE)}): tick fewer to post it there` : ''}.`;
  return page('Copy link to several setups', 'Close', `
    <p class="hint">One link holds every setup you tick, with the names you gave them. Open it on another device, or post it: whoever opens it chooses which to add, and nothing they have is changed. "Never powered up", your word checks and the paste length stay out of it: they are about your own catches and this device.</p>
    ${ticks(all.length, on.length)}<ul class="bulk-list">${all.map((x) => row(x.id, !skip.has(x.id), x.name, x.state)).join('')}</ul>`, `
    <p class="meta" id="bulk-size" role="status">${esc(said || size)}</p>
    <div class="row"><button type="button" class="copy" id="bulk-link"${link ? '' : ' disabled'}>Copy link</button><button type="button" class="ghost" id="bulk-message"${link ? '' : ' disabled'}>Copy names and link</button></div>
    ${byHand ? `<textarea id="bulk-text" readonly rows="4" aria-label="Text to copy">${esc(byHand)}</textarea>` : ''}`);
}
function pack() {
  const on = chosen(), { lang, words } = p.lang();
  const sent = on.map((x) => ({ name: ownName(x, x.state, p.speciesName, p.englishName), state: x.state }));
  const key = JSON.stringify([lang, words, on.map((x) => x.name), sent]);
  if (key === packed) return;
  packed = key; link = ''; said = ''; byHand = ''; broken = false;
  if (!on.length) return;
  const mine = turn;
  packSetups(sent, { lang, words }).then((v) => { if (mine === turn && packed === key) { link = `${p.address()}#b=${v}`; draw(); } }, () => { if (mine === turn && packed === key) { broken = true; draw(); } });
}
function copy(b: HTMLButtonElement) {
  const text = b.id === 'bulk-link' ? link : message(), k = chosen().length, mine = packed;
  if (!link) return;
  p.copy(text, b, () => { if (mine !== packed) return; said = `Copied a link to ${many(k)}. If you change ${k === 1 ? 'that setup' : 'them'} later, share a new link.`; byHand = ''; draw(); }, () => {
    if (mine !== packed) return;
    said = "Copying didn't work here. Select this and copy it yourself:"; byHand = text; draw();
    const box = document.getElementById('bulk-text') as HTMLTextAreaElement | null;
    if (box) { box.value = text; box.focus(); box.select(); }
  });
}

/* ---------- adding ---------- */
let sent: Sent[] = [], sentLang: GameLang | undefined, lost: string[] = [], failed: Unread | '' = '', reading = false;
/** What each asks for, to tell those already here. */
let keys: string[] = [];
let ticked = new Set<number>();
let useLang = false;
/** Names as typed here, by place in the link, and the boxes open to type them in. A single setup's is always open. */
let typed = new Map<number, string>(), naming = new Set<number>();
/** One setup: its name is all there is to choose. */
const one = () => mode !== 'copy' && sent.length === 1;
const ofSpecies = (i: number) => autoName(sent[i].state, p.speciesName, []);
/** The name to add a setup under: '' if it is only its species', which follows them (and the player's language). */
function nameOf(i: number): string {
  const name = cleanName(typed.get(i) ?? sent[i].name);
  return name === ofSpecies(i) ? '' : name;
}
const taken = () => [...ticked].sort((a, b) => a - b).map((i) => ({ i, name: nameOf(i), state: sent[i].state }));
function namingHtml(i: number, name: string, taken: boolean): string {
  const other = taken ? `<p class="hint">Another setup has that name, so this one will be “${esc(name)}”.</p>` : '';
  if (!one() && !naming.has(i)) return `<button type="button" class="ghost small" data-bulk-rename="${i}" aria-label="Rename ${esc(name)}">Rename</button>${other}`;
  return `<label class="bulk-name">Name<input data-bulk-name="${i}"${one() ? '' : ` aria-label="Name of ${esc(sent[i].name || ofSpecies(i))}"`} value="${esc(typed.get(i) ?? (sent[i].name || ofSpecies(i)))}" placeholder="${esc(ofSpecies(i))}" maxlength="${MAX_NAME}" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>${other}${
    one() ? `<p class="hint">Change the name if you like, for example to note where the link came from.</p>${mode === 'shown' ? `<p class="meta">${esc(about(sent[i].state))}</p>` : ''}` : ''}`;
}

const UNREAD: Record<Unread, string> = {
  damaged: 'It may have been cut off or changed when it was copied. Copy the whole link again.',
  newer: 'It was made by a newer version of this page. Close this, reload the page and try again.',
  browser: 'This browser is too old to open a link to several setups. Update it, or ask for a link to each setup.',
};
/** The link's game language where this device could take it over: another language, or word fixes of its own. */
function offered(): GameLang | null {
  const own = p.lang();
  if (mode === 'shown' || !sentLang || !LANGUAGES[sentLang.lang] || usableLang(sentLang.lang) !== sentLang.lang) return null;
  const words = Object.keys(sentLang.words).length ? sentLang.words : p.wordsFor(sentLang.lang);
  return langSig(own.lang, own.words) === langSig(sentLang.lang, words) || (sentLang.lang === own.lang && words !== sentLang.words) ? null : { lang: sentLang.lang, words };
}
function langHtml(): string {
  const to = offered(), own = p.lang();
  if (!to) return '';
  const fixes = to.lang === own.lang, mine = p.wordsFor(to.lang);
  const loses = Object.entries(mine).some(([w, v]) => v !== LANGUAGES[to.lang].terms[w] && to.words[w] !== v);
  return `<div class="bulk-lang"><label class="check"><input type="checkbox" id="bulk-lang"${useLang ? ' checked' : ''}> <span>${fixes ? "Also use this link's word fixes" : `Also switch my game language to ${esc(langName(to.lang))}`}</span></label>
    <p class="hint">${fixes ? `This link ${esc(wordDiff(to, own))}.` : `These setups come from a game in ${esc(langName(to.lang))}. Yours is set to ${esc(langName(own.lang))}.`} This changes it for every setup on this device.${loses ? ' It replaces your own word fixes for that language.' : ''}${useLang ? ` ${esc(langLine(to))}` : ''}</p></div>`;
}
/** The setup in the link that this one only repeats: the same settings with no other name, as when a message has a link to one
 * setup and a link to several with that one among them. -1 if none: two names for the same settings are two setups. */
let twins: number[] = [];
function findTwin(key: string, i: number): number {
  const same = [...keys.keys()].filter((j) => keys[j] === key), { name } = sent[i];
  const first = name ? same.find((j) => sent[j].name === name)! : same.find((j) => sent[j].name) ?? same[0];
  return first === i ? -1 : first;
}
/** The setups as they would be named beside the ones here, by their place in the link. */
function namesIfAdded(): Map<number, string> {
  const take = taken();
  return new Map(addSetups(p.store(), take, p.speciesName).added.map((x, k) => [take[k].i, x.name]));
}
/** The names of the setups here by what they ask for, but for an example that gives up its place: it won't be here.
 * Worked out again only when the list changes: every tick draws the panel. */
let here: { of: Store | null; names: Map<string, string> } | null = null;
function namesHere(): Map<string, string> {
  const of = p.store();
  if (!here || here.of !== of) here = { of, names: new Map((placeholder(of) ? [] : of?.setups ?? []).map((x) => [sentKey(x.state), x.name])) };
  return here.names;
}
/** Whose keepers here each would take, by place in the link: the page says it above Copy, but only once the setup is open. */
let risks = new Map<number, string>(), weighing = 0;
/** The list is on screen while that is still being worked out: said there, or no warning yet would read as nothing to warn about. */
let checking = false;
function riskOf(st: State, others: Setup[]): string {
  const hit = p.clashes(st, others), single = hit.length === 1;
  const species = [...new Set(hit.flatMap((x) => x.species.map((s) => p.speciesName(s.id)!)))];
  return hit.length ? `Doesn't protect some ${few(species)} that your ${single ? 'setup' : 'setups'} ${few(hit.map((x) => `“${x.name}”`))} ${single ? 'keeps' : 'keep'}.` : '';
}
/** Many setups take seconds to compare on a slow phone: a few at a time, with the panel shown meanwhile if it takes long. */
async function weigh() {
  const mine = ++weighing, during = turn, others = placeholder(p.store()) ? [] : setups(), found = new Map<number, string>(), start = Date.now();
  let rest = start;
  for (const [i, x] of others.length ? sent.entries() : []) {
    found.set(i, riskOf(x.state, others));
    if (Date.now() - rest < 50) continue;
    if (!checking && Date.now() - start > 300) { reading = false; checking = true; draw(); }
    await new Promise((r) => setTimeout(r));
    if (mine !== weighing || during !== turn) return;
    rest = Date.now();
  }
  risks = found; reading = false; checking = false;
  draw();
}
function addHtml(): string {
  if (reading) return page('Add setups', 'Cancel', '<p class="hint" role="status">Reading the link…</p>', '');
  if (failed) return page('Add setups', 'Close', `<p class="warn" role="alert"><b>This link couldn't be read.</b> ${UNREAD[failed]}</p><p class="hint">Your own setups are unchanged.</p>`, '');
  const have = namesHere(), names = namesIfAdded(), space = roomFor(p.store()), k = ticked.size;
  const lang = (useLang ? offered() : null)?.lang ?? p.lang().lang;
  const rows = sent.map((x, i) => {
    const plain = nameOf(i) || ofSpecies(i), name = names.get(i) ?? plain, same = have.get(keys[i]);
    const off = unprotected(x.state), unknown = x.state.targets.filter((t) => t.species && !p.speciesName(t.species)).length;
    return row(String(i), ticked.has(i), name, x.state, [
      ...(same ? [`You already have this one${same === plain ? '' : `, as “${same}”`}.`] : twins[i] >= 0 ? [`Twice in what you opened: the same as “${names.get(twins[i]) ?? (nameOf(twins[i]) || plain)}”.`] : []),
      ...(unknown ? [`${unknown === 1 ? 'One species isn\'t' : `${unknown} species aren't`} in our data, so ${unknown === 1 ? 'its card is' : 'their cards are'} blank.`] : []),
      ...(typedTerms(x.state.extraGuards).trim() && sentLang?.lang !== lang ? ['Has custom exclusions that may need translating for your game. Check them under What to keep.'] : []),
      ...x.notes,
    ], [off.length ? `Doesn't protect ${list(off)}.` : '', same ? '' : risks.get(i) ?? ''], ticked.has(i) ? namingHtml(i, name, name !== plain) : '');
  });
  const over = k > space;
  const foot = over ? (space ? `You have room for ${n(space)} more (${MAX_SETUPS} at most). Tick fewer, or delete some of yours first.` : `You have ${MAX_SETUPS} setups, the most this page keeps. Delete some first.`) : !k ? 'Tick at least one setup.' : checking ? 'Checking against your setups…' : '';
  return page(one() ? 'Add setup' : 'Add setups', 'Cancel', `
    <p>${one() ? '' : `This link holds ${many(sent.length)}. `}Nothing is saved until you add ${one() ? 'it' : 'them'}, and your own setups stay as they are.</p>
    ${lost.map((x) => `<p class="warn">${esc(x)}</p>`).join('')}
    ${ticks(sent.length, k)}<ul class="bulk-list">${rows.join('')}</ul>${langHtml()}`, `
    <p class="meta" id="bulk-size" role="status">${esc(foot)}</p>
    <button type="button" class="copy wide" id="bulk-add"${over || !k ? ' disabled' : ''}>${one() ? 'Add setup' : k ? `Add ${many(k)}` : 'Add setups'}</button>`);
}

/* ---------- the panel ---------- */
const panel = () => document.getElementById('bulk-panel') as HTMLDialogElement | null;
function draw(fresh = false) {
  const dlg = panel();
  if (dlg) paint(dlg, mode === 'copy' ? copyHtml() : addHtml(), fresh);
}
/** The setups or the game language changed, here or in another tab. */
export function follow() {
  if (!panel()?.open) return;
  seen = new WeakMap();
  if (mode === 'copy') pack();
  else if (!reading && !failed && !one()) {
    // Added in another tab meanwhile, from the same link perhaps: once is enough.
    const before = here?.names;
    ticked = new Set([...ticked].filter((i) => !namesHere().has(keys[i]) || before?.has(keys[i])));
    if (here!.names !== before) void weigh();
  }
  draw();
}
function tickAll(on: boolean) {
  if (mode === 'copy') { skip = new Set(on ? [] : setups().map((x) => x.id)); pack(); } else ticked = new Set(on ? sent.keys() : []);
  draw();
  // The button just pressed is off now: on to the other one, or the keyboard's place would be lost.
  panel()?.querySelector<HTMLElement>(`[data-bulk-all="${on ? '' : '1'}"]`)?.focus();
}
function open(as: typeof mode) {
  let dlg = panel();
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'bulk-panel';
    dlg.className = 'word-panel bulk';
    dlg.setAttribute('aria-labelledby', 'bulk-h');
    dlg.addEventListener('close', () => { turn++; document.documentElement.classList.remove('panel-open'); p.closed(mode, added); });
    dlg.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement, key = el.dataset.bulk;
      if (el.id === 'bulk-lang') { useLang = el.checked; return draw(); }
      if (key === undefined) return;
      if (mode === 'copy') { if (el.checked) skip.delete(key); else skip.add(key); pack(); } else if (el.checked) ticked.add(+key); else ticked.delete(+key);
      draw();
    });
    dlg.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.bulkName) { typed.set(+el.dataset.bulkName, el.value); draw(); }
    });
    // Enter is done with the name: for one setup that is all there is to choose.
    dlg.addEventListener('keydown', (e) => {
      const i = (e.target as HTMLElement).dataset.bulkName;
      if (!i || e.key !== 'Enter' || forKeyboard(e)) return;
      e.preventDefault();
      if (one()) return document.getElementById('bulk-add')!.click();
      naming.delete(+i); draw();
      dlg!.querySelector<HTMLElement>(`[data-bulk-rename="${i}"]`)?.focus();
    });
    dlg.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.id === 'bulk-close') return close();
      if (b.dataset.bulkAll !== undefined) return tickAll(!!b.dataset.bulkAll);
      if (b.dataset.bulkRename) {
        const i = b.dataset.bulkRename;
        naming.add(+i); draw();
        const box = dlg!.querySelector<HTMLInputElement>(`[data-bulk-name="${i}"]`)!;
        box.focus(); return box.select();
      }
      if (b.id === 'bulk-link' || b.id === 'bulk-message') return copy(b);
      if (b.id === 'bulk-add') {
        const take = taken().map(({ name, state }) => ({ name, state })), lang = useLang ? offered() : null, shown = mode === 'shown';
        added = true;
        close();
        if (shown) p.addShown(take[0].name); else p.add(take, lang);
      }
    });
    document.body.append(dlg);
  }
  mode = as; typed = new Map(); naming = new Set(); risks = new Map(); added = false; checking = false; turn++;
  draw(true);
  if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
  document.documentElement.classList.add('panel-open');
  dlg.scrollTop = 0;
  document.getElementById('bulk-close')?.focus();
}
function close() {
  const dlg = panel();
  if (!dlg?.open) return;
  if (typeof dlg.close === 'function') dlg.close(); else { dlg.removeAttribute('open'); dlg.dispatchEvent(new Event('close')); }
}

export function openCopy() {
  skip = new Set(); packed = ''; link = ''; said = ''; byHand = '';
  open('copy');
  pack();
  draw();
}
/** Adding the settings a link put on screen. lang: the game language it came with. */
export function openShown(state: State, lang: string) {
  sent = [{ name: '', state, notes: [] }]; sentLang = { lang, words: {} };
  failed = ''; reading = false; useLang = false; lost = [];
  keys = [sentKey(state)]; twins = [-1]; ticked = new Set([0]);
  open('shown');
}
export function openAdd(links: PastedLink[]) {
  sent = []; failed = ''; reading = true; useLang = false; lost = [];
  open('add');
  const mine = turn;
  readLinks(links).then((b) => {
    if (mine !== turn) return;
    sent = b.setups; sentLang = b.lang;
    lost = [
      ...(b.unread ? [`${b.unread === 1 ? 'One link' : `${b.unread} links`} couldn't be read, so ${b.unread === 1 ? 'its setups are' : 'their setups are'} missing here.`] : []),
      ...(b.more ? [`${many(b.more, 'more setup')} didn't fit: a device keeps ${MAX_SETUPS} at most.`] : []),
    ];
    // Ticked: all that are new here, once each, as far as they fit. A single one is what was asked for.
    keys = sent.map((x) => sentKey(x.state));
    twins = keys.map(findTwin);
    ticked = new Set([...sent.keys()].filter((i) => one() || !namesHere().has(keys[i]) && twins[i] < 0).slice(0, one() ? 1 : roomFor(p.store())));
    useLang = !p.lang().chosen && !!offered();
    void weigh();
  }, (e) => { if (mine === turn) { reading = false; failed = e instanceof UnreadError ? e.why : 'damaged'; draw(); } });
}
