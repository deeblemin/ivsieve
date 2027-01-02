/* The page of a setup for all species: its cards, what it adds to the options, and its strings. The rest of the page reaches it through
   `forAll` (kind.ts), once it is loaded. */
import { dexInfo, displayName, SPECIES, storageForm, type SpeciesRow } from '../../data';
import { RANKINGS, type Cup } from '../../data/rankings';
import { digit, starKept, stars as starsOf, type KeepStars } from '../../engine/appraisal';
import { dexTerms } from '../../engine/forms';
import { plain } from '../../engine/levels';
import { byStatsAlone, compile } from '../../engine/simulate';
import { ivIndex } from '../../engine/stats';
import type { IV } from '../../engine/types';
import { changedCopyHtml, clashHtml, coverHtml, otherSetups, twoMegasHtml } from '../beforeCopying';
import { bar } from '../bottomBar';
import { markEngine, pool, compute } from '../build';
import { cardOpen, isOpen, keyOf } from '../cardState';
import { leaguesHtml, listNames, prose } from '../cardText';
import { drawNote, ruleHtml } from '../cardView';
import { copiedLately, lastCopied } from '../copies';
import { answered } from '../device';
import { $, announce, check, esc, focusQuietly, markField, opt } from '../dom';
import { boundProblem, type Bound } from '../fields';
import { KEEPS } from '../linkSafety';
import { n } from '../num';
import type { OptimizeInput } from '../optimize';
import { daysBad } from '../options';
import { paint } from '../paint';
import { byId, findSpecies, plan, ruleKeepers, type Borrowed, type Clash } from '../plan';
import { drawResult, langNotes, noStrings, piecesHtml, reviewHtml, REVIEW_TAG, said, show, stepsHtml, unsafe, watchSlow, written } from '../results';
import { page, slot, state } from '../session';
import { midWord, onLookUp, showSuggestions } from '../speciesBox';
import { marksKept } from '../starts';
import { ALL_DAYS, blankTarget, guardsFor, LEAGUES, LEN_PRESETS, rule, shadowsOf, SPECIAL_LABELS, type AllPart, type Amount, type League, type OwnNumbers, type RaidList, type Rule, type Special, type State, type Target } from '../state';
import { reloadIfStale } from '../stale';
import { stayPut } from '../stay';
import { jobId, jobKey, lastInput, newJob, setExtraCopies, setModelPieces, setShownEach, setShownKey, setShownNames, setShownPieces, setShownUserTerms } from '../strings';
import { translateWith } from '../translate';
import { withUndo } from '../undo';
import type { AllResult, AllTask } from './job';
import { formName, formsOfPick } from './keep';
import { keptFor, pasteCount, solveAll, type AllOutcome, type Run } from './solve';
import { byLeague, dateText, days, earlierText, exceptionText, generalText, leagueName, leaguesText, nameOf, noPvp, RAID_LABELS, rulesText, shortName, starsText } from './text';
import { asksOf, CUP_TOP, generalRules, lineOf, numbersOf, raidDexes, rankedDexes, scopeOf, type AllState, type General } from './wants';

/** The day the rankings are from. */
export const RANKED_ON = RANKINGS.date;
const st = () => state as AllState;
const all = (): AllPart => state.all!;

/* ---------- the cards ---------- */
const NUMBERS: [keyof OwnNumbers, Bound][] = [
  ['species', { label: 'Top species per league', min: 0, max: 1000, blank: null }], ['top', { label: 'Best IVs kept for those', min: 1, max: 4096, blank: null }],
  ['master', { label: 'In Master League', min: 1, max: 4096, blank: null }], ['rest', { label: 'Best IVs kept for the others', min: 0, max: 4096, blank: null }],
  ['score', { label: 'If they score at least', min: 0, max: 100, blank: null }], ['near', { label: 'Or can reach this % of the CP cap', min: 0, max: 100, blank: null }],
];
const AMOUNT_LABELS: [Amount, string][] = [['most', 'Most: safest, more left to check'], ['fewer', 'Fewer'], ['fewest', 'Fewest: least left to check'], ['own', 'Your own numbers']];

const cupHtml = (c: Cup, a: AllPart) => check(`data-all-cup="${esc(c.id)}"`, a.cups.includes(c.id), `${esc(c.name)} <span class="meta">${leagueName(c.league)}${c.date === RANKINGS.date ? '' : `, ranked ${esc(dateText(c.date))}`}</span>`);
function keepersCard(): string {
  const a = all(), none = noPvp(a), v = numbersOf(a);
  const cups = RANKINGS.cups, known = new Set(cups.map((c) => c.id)), gone = a.cups.filter((c) => !known.has(c));
  const ended = cups.filter((c) => c.ended).sort((x, y) => y.date.localeCompare(x.date));
  return `<div class="card" data-key="pvp">
    <header><h3 id="pvp-h" tabindex="-1">PvP keepers</h3></header>
    <div class="leagues" role="group" aria-labelledby="pvp-l"><p id="pvp-l">Keep the best for</p><div class="row">${LEAGUES.map((l) =>
      `<button type="button" class="small" data-all-league="${l}" aria-pressed="${a.leagues.includes(l)}">${leagueName(l)}</button>`).join('')}</div>
      <div class="row one"><button type="button" class="small" id="no-pvp" aria-pressed="${none}">I don't play PvP</button></div></div>
    <div${none ? ' hidden' : ''}><label class="apart">How much to keep<select id="all-amount">${AMOUNT_LABELS.map(([x, l]) => opt(x, l, a.amount)).join('')}</select></label></div>
    <p class="hint" id="all-says">${esc(rulesText(a))}</p>
    <div${none ? ' hidden' : ''}><details id="all-own"><summary>Set the numbers yourself</summary>
      <div class="grid">${NUMBERS.map(([k, b]) => `<label>${b.label}<input inputmode="numeric" data-all-own="${k}" value="${esc(v[k])}" autocomplete="off"></label>`).join('')}</div>
      <p class="hint">Scores are PvPoke's, from 0 to 100, for how well a species does in a league. The CP cap counts because a move update can lift a weak species to the top, as long as it has the CP: 0 turns that off. A species that no ranking has, such as Smeargle, counts as a top one where it can reach that much of the cap (90% if you put 0).</p></details>
    <details id="all-cups"><summary>Limited cups${a.cups.length ? ` (${a.cups.length} on)` : ''}</summary>
      <p class="hint">Tick a cup you play: its top ${CUP_TOP} species count as top species of its league.</p>
      ${cups.filter((c) => !c.ended).map((c) => cupHtml(c, a)).join('')}
      ${ended.length ? `<details id="cups-ended"${ended.some((c) => a.cups.includes(c.id)) ? ' open' : ''}><summary>Earlier cups</summary>
        <p class="hint">PvPoke no longer lists these. Each goes by its last ranking, for when it comes back.</p>${ended.map((c) => cupHtml(c, a)).join('')}</details>` : ''}
      ${gone.map((c) => check(`data-all-cup="${esc(c)}"`, true, `${esc(c.replace(/-\d+$/, ''))} <span class="meta">no longer ranked, so nothing is kept for it</span>`)).join('')}</details>
    ${check('id="all-megas"', a.megas, 'Keep the best for Mega Evolutions too')}</div>
    <p class="hint">Rankings from <a href="https://pvpoke.com/rankings/">PvPoke</a>, ${esc(dateText(RANKINGS.date))}.</p>
  </div>`;
}

/** Typed in the search box over the exceptions. Not saved. */
let finding = '';
/** From this many, the exceptions can be searched. */
const SEARCHED = 8;
function headHtml(): string {
  const k = state.targets.length;
  return `<div class="all-h" data-key="ex-h"><h3>Your exceptions${k ? ` (${n(k)})` : ''}</h3>
    <p class="hint">${k ? 'These rules win over the ones above, league by league.' : 'A species you want to treat differently: its own rules, none kept for PvP, or left alone.'}</p>
    ${k >= SEARCHED || finding ? `<label>Find an exception<input id="ex-find" type="search" value="${esc(finding)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}</div>`;
}
const HOWS: [Target['how'] | 'rules', string][] = [['rules', 'Its own rules'], ['none', 'Keep none for PvP'], ['leave', 'Leave alone']];

function exceptionCard(t: Target, i: number, general: Map<string, General[]>, first: Map<string, number>): string {
  const s = byId.get(t.species), open = isOpen(t), name = s ? displayName(s) : t.species ? 'Unknown species' : 'New exception';
  const lost = !!finding.trim() && !!s && !name.toLowerCase().includes(finding.trim().toLowerCase()) && !open;
  const twin = s ? first.get(s.id)! : i, earlier = s ? earlierText(s) : '';
  const others = s ? byLeague(general.get(s.id) ?? []).filter((g) => !t.rules.some((r) => r.league === g.league)) : [];
  const row = `<div class="exc-row"><div><b id="card-h-${i}" tabindex="-1">${esc(name)}</b>${open ? '' : `<span class="meta">${esc(exceptionText(t))}</span>`}</div>${t.species ? `<button type="button" class="ghost small" data-toggle="${i}" aria-expanded="${open}" aria-controls="card-b-${i}" aria-label="${open ? 'Done with' : 'Edit'} ${esc(name)}">${open ? 'Done' : 'Edit'}</button>` : ''}</div>`;
  if (!open) return `<div class="card exc closed" data-key="${keyOf(t)}" data-i="${i}"${lost ? ' hidden' : ''}>${row}</div>`;
  const how = t.how ?? 'rules', twice = new Set(t.rules.map((r) => r.league)).size < t.rules.length;
  return `<div class="card exc" data-key="${keyOf(t)}" data-i="${i}">${row}
    ${t.species && !s ? '<p class="warn">This species isn\'t in our data, so this exception does nothing. Pick another, or remove it.</p>' : ''}
    <div id="card-b-${i}">
    <div class="combo"><label for="sp-${i}">Species</label>
      <input id="sp-${i}" role="combobox" aria-expanded="false" aria-controls="sl-${i}" aria-autocomplete="list" data-t="${i}" data-k="speciesName" value="${s ? esc(displayName(s)) : ''}" placeholder="Type a name, e.g. Medicham" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="shint-${i}">
      <ul class="suggest" id="sl-${i}" role="listbox" aria-label="Matching species" hidden></ul></div>
    ${twin !== i ? `<p class="hint twin">${esc(name)} has another exception: both count. <button type="button" class="ghost small" data-goto="${twin}">Go to it</button></p>` : ''}
    <div class="leagues hows" role="group" aria-label="What to do with it"><div class="row">${HOWS.map(([h, l]) => `<button type="button" class="small" data-ex-how="${i}|${h}" aria-pressed="${h === how}">${l}</button>`).join('')}</div></div>
    ${specialWarning(t, s)}
    <p class="hint" data-key="note" data-shint id="shint-${i}"></p>
    ${how === 'leave' ? '<p class="hint">It is never selected, whatever its IVs.</p>' : how === 'none' ? `<p class="hint">None is kept for this species in any league.${esc(stillKept(t, s))} Hundos and the others under What to keep still stay.</p>` : ''}
    ${s && earlier ? check(`data-t="${i}" data-k="family"`, t.family, esc(earlier)) : ''}
    ${how === 'rules' ? `${leaguesHtml(t, i).replace(/<p class="hint">Tap every league[^<]*<\/p>/, '<p class="hint">For any other league, the rules above decide.</p>')}
      ${others.length ? `<p class="hint">By the rules above: ${esc(others.map(generalText).join('; '))}.</p>` : ''}
      ${t.rules.map((_, ri) => ruleHtml(t.rules, i, ri)).join('')}
      ${twice ? '<p class="hint">A Pokémon that meets either rule for a league stays.</p>' : ''}` : ''}
    ${how === 'leave' ? '' : `<label class="apart">3-star ones, for raids<select data-ex-stars="${i}">${opt('', `As under What to keep${s ? ` (${listStars(asksOf({ ...st(), targets: [] }, RANKINGS).stars.get(storageForm(s).dex))})` : ''}`, t.stars === undefined ? '' : String(t.stars))}${opt('true', 'Keep', String(t.stars))}${opt('attack', 'Keep those with 15 Attack', String(t.stars))}${opt('false', "Don't keep", String(t.stars))}</select></label>`}
    <div class="row end"><button type="button" class="ghost" data-del="${i}" aria-label="Remove this exception${s ? `: ${esc(name)}` : ''}">Remove this exception</button></div></div>
  </div>`;
}
/** Short, to fit in a list on a small phone. */
const listStars = (keep: KeepStars | undefined) => (keep === 'attack' ? '15 Attack' : starsText(keep));
/** Who else some of these numbers are kept for: "Keep none" of Vaporeon leaves the best Eevee for Umbreon. */
function stillKept(t: Target, s: SpeciesRow | undefined): string {
  if (!s) return '';
  const scope = scopeOf(t, s), names = [...new Set(asksOf(st(), RANKINGS).wants.filter((w) => w.id !== s.id && w.dexes.some((d) => scope.includes(d))).map((w) => shortName(w.id)))];
  return names.length ? ` Some of ${t.family && scope.length > 1 ? 'its line' : 'them'} are still kept for ${listNames(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names)}.` : '';
}

/** The setup the cards were last drawn for. */
let drawnFor: string | null = null;
export function renderAll(fresh = false) {
  const general = generalRules(all(), RANKINGS), first = new Map<string, number>();
  state.targets.forEach((t, i) => { if (t.species && !first.has(t.species)) first.set(t.species, i); if (!t.species) cardOpen.set(t, true); });
  // Undo draws everything anew too, but for the same setup: what was looked up there stays.
  if (fresh) { noRoom = []; if (drawnFor !== slot()) { finding = ''; looked = null; asking = ''; asked = null; } }
  drawnFor = slot();
  paint($('#targets'), [keepersCard(), headHtml(), ...state.targets.map((t, i) => exceptionCard(t, i, general, first)), ruledHtml(general)], fresh);
  state.targets.forEach((t, i) => { if (isOpen(t)) drawNote(t, i); });
  $('#list-top').hidden = true;
  $('#add').textContent = '+ Add an exception';
  $<HTMLButtonElement>('#add').disabled = false;
  $('#add-full').hidden = true;
  markNumbers();
}

const problemsNow = () => (all().amount === 'own' && !noPvp(all()) ? NUMBERS.flatMap(([k, b]) => { const p = boundProblem(all().own[k], b); return p ? [{ k, b, p }] : []; }) : []);
function markNumbers() {
  const bad = problemsNow();
  for (const [k] of NUMBERS) {
    const el = document.querySelector<HTMLInputElement>(`[data-all-own="${k}"]`), p = bad.find((x) => x.k === k)?.p ?? null;
    if (el && (p || el.getAttribute('aria-invalid') === 'true')) markField(el, p, true);
  }
  if (bad.length) $<HTMLDetailsElement>('#all-own').open = true;
}
/** The player's own numbers that can't be read: the strings wait for them. */
export const numberProblems = (): string[] => problemsNow().map(({ b, p }) => `PvP keepers, ${b.label}: ${p}`);

/* ---------- which catches, and what to keep ---------- */
const DAY = 86_400_000;
/** Under the days: how far back to go to miss nothing since the last time. */
export function daysHtml(): string {
  const at = lastCopied(slot()), ago = at === null ? 0 : (Date.now() - at) / DAY;
  if (at === null || ago < 1 || ago > 3000) return '';
  const need = Math.floor(ago + 0.5) + 1; // a day to spare: what was sorted then is only looked at again
  const since = `You last copied these strings ${Math.floor(ago) === 1 ? 'a day' : `${n(Math.floor(ago))} days`} ago.`;
  return `<p class="hint since">${since} ${state.catchDays === need && !daysBad ? `${n(need)} days covers everything since.` : `<button type="button" class="link" data-days="${need}">Use ${n(need)} days</button> to cover everything since.`}</p>`;
}
/** Of the kinds that are never sorted, the species an exception sorts all the same. */
function sortedAnyway(kind?: Special): number[] {
  const kinds = SPECIAL_LABELS.filter(([k]) => !all().sort.includes(k) && (!kind || k === kind)).flatMap(([k]) => RANKINGS.special[k]);
  if (!state.targets.some((t) => t.how !== 'leave' && t.species)) return [];
  const now = new Set(asksOf(st(), RANKINGS).dexes);
  return kinds.filter((d) => now.has(d));
}
const fewNames = (dexes: number[]) => { const names = dexes.map(dexName); return listNames(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names); };
/** An exception for a Legendary species has the strings select it, which its box under What to keep says they never do. */
function specialWarning(t: Target, s: SpeciesRow | undefined): string {
  if (!s || t.how === 'leave') return '';
  const dexes = scopeOf(t, s), kind = SPECIAL_LABELS.find(([k]) => sortedAnyway(k).some((d) => dexes.includes(d)));
  if (!kind) return '';
  return `<p class="warn" data-key="special">${kind[1] === 'Ultra Beasts' ? kind[1] : `${kind[1]} Pokémon`} are left alone, but not with an exception like this: strings then select every ${esc(prose(storageForm(s)))} that nothing here keeps. To never select one, choose Leave alone.</p>`;
}
/** What What to keep has more of here: raids, Legendary ones and the like, and how many pastes. */
export function keepHtml(): string {
  const a = all(), anyway = sortedAnyway(), most = Math.max(...Object.values(RANKINGS.raid.types).map((x) => x.length)), len = state.maxLen;
  const names = a.raid === 'none' || a.raid === 'all' ? [] : [...raidDexes(st(), RANKINGS).keys()].map(dexName).sort((x, y) => x.localeCompare(y));
  const usual = pasteCount({ all: { ...a, pastes: 'usual' }, targets: state.targets }, len), fewer = pasteCount({ all: { ...a, pastes: 'fewer' }, targets: state.targets }, len);
  return `<label>For raids, keep 3-star ones of<select id="all-raid">${RAID_LABELS.filter(([v]) => v === 'none' || v === 'all' || Number(v) <= most).map(([v, l]) => opt(v, l, a.raid)).join('')}</select></label>
    ${a.raid === 'none' ? '' : check('id="all-raid-attack"', a.raidAttack, 'Only those with 15 Attack')}
    ${names.length ? `<details class="why" id="raid-list"><summary>Which ${names.length} species</summary><p class="hint">${esc(listNames(names))}, and their earlier evolutions. Strongest by Attack and moves, worked out by IV Sieve from the game's data. To add or drop one, make an exception for it.</p></details>` : ''}
    <h3 class="group">Never sorted</h3>
    <div class="grid guards">${SPECIAL_LABELS.map(([k, l]) => check(`data-all-special="${k}"`, !a.sort.includes(k), l)).join('')}</div>
    ${anyway.length ? `<p class="warn" id="sorted-anyway">Sorted all the same, by your exceptions: ${esc(fewNames(anyway))}.</p>` : ''}
    ${usual > fewer ? `<label class="apart">Number of pastes<select id="all-pastes">${opt('usual', `${usual}: fewest left to check`, a.pastes)}${opt('fewer', `${fewer}: quicker, more left to check`, a.pastes)}</select></label>` : ''}`;
}
const dexName = (dex: number) => prose(SPECIES.find((s) => s.dex === dex)!).replace(/ \(.*\)$/, '');
/** Said first among what always stays. */
export const alwaysKept = (): string[] => {
  const a = all(), special = SPECIAL_LABELS.filter(([k]) => !a.sort.includes(k)).map(([k, l]) => { const but = sortedAnyway(k); return but.length ? `${l} (not ${fewNames(but)})` : l; });
  return [...(a.raid === 'none' ? [] : [`${a.raid === 'all' ? '3 stars' : '3-star raid attackers'}${a.raidAttack ? ' with 15 Attack' : ''}`]), ...special];
};

/* ---------- questions first ---------- */
/** Setups whose player said that catches of any age are meant. */
const anyAge = answered('ivsieve-any-age-ok');
export function waiting(): { html: string; short: string } | null {
  if (state.catchDays || anyAge.read().has(slot())) return null;
  return { short: 'No strings yet: a question about how far back to go.', html: `<div class="note-ask" id="any-age"><p class="warn"><b>Pokémon of any age?</b> These strings would select most of your storage, old ones too.</p>
    <div class="row"><button type="button" class="ghost" data-days="${ALL_DAYS}">Only the last ${ALL_DAYS} days</button><button type="button" class="ghost" id="any-age-ok">Yes, any age</button></div></div>` };
}

/* ---------- building ---------- */
/** Steps on the workers: those of a build that was replaced are never answered. */
const onPool = (id: number): Run => {
  const gen = pool!.next();
  return (tasks) => new Promise((done, fail) => {
    const out: AllResult[] = [];
    let left = tasks.length;
    if (!left) done([]);
    tasks.forEach((t: AllTask, i) => pool?.add(gen, t, (r) => {
      if (id === jobId) watchSlow(id);
      if (r.error) return fail(new Error(r.error));
      out[i] = r;
      if (!--left) done(out);
    }));
  });
};
/** Without workers, on the page, with a breath between steps so that it still answers. */
const onPage = (id: number): Run => async (tasks) => {
  const { runAll } = await import('./job'), out: AllResult[] = [];
  for (const t of tasks) {
    await new Promise((r) => setTimeout(r));
    if (id !== jobId) return new Promise(() => {});
    out.push(runAll(t));
  }
  return out;
};
let made: AllOutcome | null = null;
export function build(input: OptimizeInput) {
  const id = newJob(), run = pool ? onPool(id) : onPage(id);
  watchSlow(id);
  solveAll(structuredClone(st()), RANKINGS, { guards: guardsFor(state), own: input.own ?? [], extraTerms: input.extraTerms, maxLen: input.maxLen, words: input.words! }, run)
    .then((o) => { if (id === jobId) { markEngine(); show({ id, outcome: null, all: o }); } }, (e: unknown) => { if (id === jobId) show({ id, outcome: null, error: String(e) }); });
}
/** The workers failed: the same again on the page. */
export const rebuild = () => compute();

/* ---------- the strings ---------- */
export function showAll(o: AllOutcome) {
  $('#result').classList.remove('busy');
  made = o;
  if (o.out.join() !== noRoom.join()) { noRoom = o.out; if (asking) stayPut(() => renderAll()); }
  if (o.wrong.length) { console.error(o.wrong); return unsafe(o.wrong.slice(0, 5)); }
  const { input } = lastInput!;
  if (!o.pieces.length) return noStrings('<p class="warn"><b>Nothing to transfer.</b> These settings keep every Pokémon they cover, so there is no string to paste.</p>', 'Nothing to transfer with these settings.');
  const texts = written(o.pieces, input);
  if (!texts) return;
  const tr = (t: string) => translateWith(t, input.words!), own = (input.own ?? []).filter(byStatsAlone);
  setModelPieces(o.pieces.map((p) => [p.core!, ...own].join('&')));
  setShownPieces(texts);
  setShownNames(o.pieces.map((p) => `${n(p.dexes.length)} species`));
  setShownEach({}); setShownUserTerms(input.own ?? []); setShownKey(jobKey);
  const guards = guardsFor(state).filter((g) => g !== 'mega0');
  // The pastes without their IVs: their numbers, age and protections, with the terms that protect Mega Evolved ones of a number if there is room.
  const megas = o.pieces.flatMap((p) => p.core!.split('&').filter((t) => /^!\d+,.*mega0/.test(t)));
  const leftWith = (terms: string[]) => [tr([dexTerms(o.pieces.flatMap((p) => p.dexes).sort((a, b) => a - b)).join(','), ...terms, ...input.extraTerms, ...guards].join('&')), ...(input.own ?? [])].filter(Boolean).join('&');
  const full = leftWith(megas), leftText = full.length > input.maxLen ? leftWith([]) : full, reviewText = tr([...input.extraTerms, `!#${REVIEW_TAG}`].join('&'));
  setExtraCopies([reviewText, `#${REVIEW_TAG}`, '', '', leftText]); // 2 and 3 are set while the notes below are drawn
  const dexes = o.pieces.flatMap((p) => p.dexes).sort((a, b) => a - b), count = o.pieces.length, k = state.targets.filter((t) => t.species).length;
  const longer = count > 1 && LEN_PRESETS.find((l) => l > input.maxLen && pasteCount(st(), l) === 1);
  const byHand = marksKept(state), cover = coverHtml(), { warn, note } = langNotes(), old = (Date.now() - Date.parse(RANKINGS.date)) / DAY;
  const caught = state.catchDays ? `caught in the last ${days(state.catchDays)}` : 'you have, of any age';
  const copied = copiedLately(texts);
  drawResult(`
    <p class="meta" id="status" role="status"></p>
    <div class="facts">
      <div><b>${count}</b><span class="meta">${count === 1 ? 'paste' : 'pastes'}</span></div>
      <div><b>${n(dexes.length)}</b><span class="meta">species covered</span></div>
      <div><b>${n(k)}</b><span class="meta">${k === 1 ? 'exception' : 'exceptions'}</span></div>
    </div>
    <p class="ok">✓ Checked: no keeper under its CP cap is selected.</p>
    ${cover.off}${warn}
    ${o.out.length ? `<p class="warn">Left alone, as there is no room in a paste for all they keep: ${esc(listNames(o.out.map(dexName)))}.</p>` : ''}
    ${old > 75 ? `<p class="warn">These rankings are from ${esc(dateText(RANKINGS.date))}. Species that got better since may not be kept. Reload the page for newer ones.</p>` : ''}
    ${clashHtml(clashes())}
    ${twoMegasHtml([{ scope: dexes }], dexes, tr)}
    ${changedCopyHtml()}
    <div class="before" id="before" role="group" aria-labelledby="before-h"><h3 id="before-h">What these can transfer</h3>
      <p>${shadowsOf(state) === 'only' ? 'Only Shadow Pokémon: ' : ''}<b>Most of what ${state.catchDays ? 'you caught' : 'you have'}${state.catchDays ? ` in the last ${days(state.catchDays)}` : ', of any age'}, of nearly every species</b>, except your keepers. Expect hundreds of Pokémon at once: scroll through them before you transfer.${shadowsOf(state) === 'both' ? ' Shadow Pokémon too.' : ''}</p>
      ${noPvp(all()) ? '<p><b>None are kept for PvP</b>, except by your exceptions.</p>' : ''}
      <div class="age"><p>${state.catchDays ? `Only Pokémon ${caught}.` : 'Pokémon of any age.'}</p>
      <button type="button" class="ghost small" data-days="${state.catchDays ? 0 : ALL_DAYS}" data-wide="Only the last ${ALL_DAYS} days">${state.catchDays ? 'Any age' : `Only the last ${ALL_DAYS} days`}</button></div>
      ${cover.stays}</div>
    ${longer && onApple() ? `<p class="hint" id="one-paste">On an iPhone or iPad, one paste may do all of this. <button type="button" class="link" id="go-len">Choose ${n(longer)} characters or more</button> under This device, then run the paste test there.</p>` : ''}
    ${piecesHtml(texts, o.pieces.map((p) => `${n(p.dexes.length)} species`), copied, input.maxLen, '')}
    ${note}
    ${stepsHtml(byHand, `Then open “After you transfer: check what stayed”.`)}
    ${reviewHtml(count, byHand, reviewText)}
    <details class="review" id="rest"${copied.every(Boolean) ? ' open' : ''}><summary>After you transfer: check what stayed</summary>
      <p>Most of what stays isn't a keeper: it only looks like one to a search.</p>
      <ol class="tight">
        <li>Once you have transferred what ${count === 1 ? 'the paste' : `all ${count} pastes`} found, paste this search. It has the same species, age and protections as the ${count === 1 ? 'paste' : 'pastes'}, but no IVs, so it shows what ${count === 1 ? 'it' : 'they'} left.
          <button type="button" class="ghost" data-xcopy="${LEFT}">Copy the search for what stayed</button></li>
        <li>Appraise each one, and check here whether it's a keeper.
          ${lookHtml(o)}</li>
        <li>${byHand.tag ? 'Tag the keepers, so this search and later strings skip them.' : byHand.favorite ? 'Favorite the keepers, so this search and later strings skip them.' : 'Mark the keepers. For later strings to skip them, turn on Favorited or Tagged under What to keep.'} The others can go.</li>
      </ol></details>
    <details class="stays"><summary>What stays, and what was checked</summary>
      ${cover.full}
      <p class="meta">Left alone altogether: any too new to have a ranking.</p>
      <h3 class="group">What was checked</h3>
      <p class="meta checked">No keeper IV matches any string, at any level, in every form, and no string selects a species it isn't for.</p>
    </details>`);
  bar(`${shadowsOf(state) === 'only' ? 'Shadow only · ' : ''}${count} ${count === 1 ? 'paste' : 'pastes'} · ${n(dexes.length)} species`);
  said(`Strings updated: ${count} ${count === 1 ? 'paste' : 'pastes'} for ${n(dexes.length)} species.`);
}
/** iPhones and iPads take much longer pastes than Android. An iPad says it is a Mac, but no Mac has a touch screen. */
const onApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Where the search for what stayed is among the texts a button copies (0 to 3 are taken). */
const LEFT = 4;

/* ---------- looking a species up ---------- */
let looked: { id: string; iv: string[] } | null = null;
onLookUp((s, el) => {
  if (el.id === 'rule-sp') return ask(displayName(s));
  look(s.id); drawLook();
});
/** To the IV check, which keeps the IVs typed for the same species. */
function look(id: string) { looked = { id, iv: looked?.id === id ? looked.iv : ['', '', ''] }; }
const LOOK = '<p class="hint">Type its species and pick it from the list, then type its IVs.</p>';
function lookHtml(o: AllOutcome): string {
  const s = looked && byId.get(looked.id);
  return `<div class="look" id="look">
    <div class="combo"><label for="look-sp">Species</label>
      <input id="look-sp" role="combobox" aria-expanded="false" aria-controls="look-l" aria-autocomplete="list" data-look data-k="speciesName" value="${s ? esc(displayName(s)) : ''}" placeholder="Type a name, e.g. Medicham" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <ul class="suggest" id="look-l" role="listbox" aria-label="Matching species" hidden></ul></div>
    <p class="hint" data-shint></p>
    <div id="look-out">${s ? foundHtml(s, o) : LOOK}</div></div>`;
}
function drawLook() {
  const s = looked && byId.get(looked.id), out = document.getElementById('look-out');
  if (made && out) stayPut(() => paint(out, s ? foundHtml(s, made!) : LOOK));
}
/** Why the strings leave a number alone. */
function whyAlone(dex: number, out: readonly number[]): string {
  if (state.targets.some((t) => { const s = byId.get(t.species); return t.how === 'leave' && s && scopeOf(t, s).includes(dex); })) return 'your exception says so';
  const special = SPECIAL_LABELS.find(([k]) => !all().sort.includes(k) && RANKINGS.special[k].includes(dex));
  if (special) return `${special[1] === 'Ultra Beasts' ? 'Ultra Beasts are' : `${special[1]} Pokémon are`} never sorted, unless you change that under What to keep`;
  if (out.includes(dex)) return 'there is no room in a paste for all it keeps';
  if (rankedDexes(RANKINGS).has(dex)) return 'the game never lets you transfer it';
  return 'it is too new to have a ranking';
}
/** The table of one IV's stats comes with the keeper tables' file, asked for when the first IV is typed. */
let tables: typeof import('../ivTables') | null = null;
function standingHtml(wants: Wants): string {
  const iv = typedIv();
  if (!iv || !wants.length) return '';
  if (!tables) { void import('../ivTables').then((m) => { tables = m; drawLook(); }, () => { reloadIfStale('page'); }); return ''; }
  return tables.standingsHtml(wants.flatMap((w) => { const s = byId.get(w.id); return s ? formsOfPick(s).map((f) => ({ s: f, name: formName(f, s), rules: w.rules })) : []; }), iv);
}
type Wants = ReturnType<typeof asksOf>['wants'];
/** What is kept for PvP of a number, by species it is or can become, its own first: "Great League: best 100, ranked 12". */
function keptLines(s: SpeciesRow, wants: Wants, general: Map<string, General[]>): { id: string; says: string[] }[] {
  const by = new Map<string, string[]>();
  for (const w of [...wants].sort((x, y) => Number(y.id === s.id) - Number(x.id === s.id))) {
    const own = state.targets.some((t) => !t.how && t.species === w.id && t.rules === w.rules);
    const gs = byLeague((general.get(w.id) ?? []).filter((g) => w.rules.some((r) => r.league === g.league)));
    by.set(w.id, [...(by.get(w.id) ?? []), ...(own ? [`your exception: ${exceptionText({ species: '', family: true, rules: w.rules })}`] : gs.map(generalText))]);
  }
  return [...by].map(([id, says]) => ({ id, says }));
}
/** The exceptions that cover a number: its own, and those of what it can become. */
const covering = (dex: number) => state.targets.filter((t) => { const s = byId.get(t.species); return s && scopeOf(t, s).includes(dex); });
/** Whose "Keep none for PvP" covers a number. */
const noneFor = (dex: number) => [...new Set(covering(dex).filter((t) => t.how === 'none').map((t) => shortName(t.species)))];
const evolves = (dex: number) => SPECIES.some((x) => x.dex !== dex && lineOf(x).includes(dex));
/** Why nothing is kept of a number. */
function whyNone(dex: number): string {
  const none = noneFor(dex);
  if (none.length) return `: your ${none.length === 1 ? 'exception' : 'exceptions'} for ${listNames(none)} ${none.length === 1 ? 'says' : 'say'} so`;
  if (noPvp(all())) return '';
  if (RANKINGS.unranked.includes(dex)) return ': no ranking has it, and its CP is too low for the leagues you play';
  return evolves(dex) ? ': neither it nor anything it evolves into does well enough in the leagues you play' : ": it doesn't do well enough in the leagues you play";
}
function foundHtml(s: SpeciesRow, o: AllOutcome): string {
  const { dex } = storageForm(s), name = prose(storageForm(s));
  const add = `<div class="row">${exceptionButton(s.id)}</div>`;
  if (!o.pieces.some((p) => p.dexes.includes(dex))) return `<p><b>${esc(name)} is left alone:</b> ${esc(whyAlone(dex, o.out))}.</p>${add}`;
  const asks = asksOf(st(), RANKINGS), wants = asks.wants.filter((w) => w.dexes.includes(dex));
  const lines = keptLines(s, wants, generalRules(all(), RANKINGS)).map(({ id, says }) => `<li>${id === s.id ? '' : `<b>As ${esc(nameOf(id))}:</b> `}${esc(says.join('; '))}</li>`);
  const at = o.pieces.findIndex((p) => p.dexes.includes(dex)), iv = looked!.iv;
  return `${lines.length ? `<p>Kept for PvP:</p><ul class="tight">${lines.join('')}</ul>` : `<p>No ${esc(name)} is kept for PvP${esc(whyNone(dex))}.</p>`}
    <p class="hint">${raidText(asks.stars.get(dex))}${o.pieces.length > 1 ? `It is in paste ${at + 1} of ${o.pieces.length}.` : ''}</p>
    <p id="look-iv">Check one ${esc(name)}'s IVs:</p>
    <div class="ivrow" role="group" aria-labelledby="look-iv">${['Attack', 'Defense', 'HP'].map((x, j) => `<label>${x}<input inputmode="numeric" maxlength="2" data-look-iv="${j}" value="${esc(iv[j])}" placeholder="0-15" autocomplete="off"></label>`).join('')}</div>
    <p class="hint" id="look-says" aria-live="polite">${esc(ivText(dex, o, wants, asks.stars.get(dex)))}</p><div>${standingHtml(wants)}</div>${add}`;
}
const raidText = (stars: KeepStars | undefined) => (stars ? `3-star ones${stars === 'attack' ? ' with 15 Attack' : ''} are kept for raids. ` : '');
const exceptionButton = (id: string) => `<button type="button" class="ghost small" data-look-add="${esc(id)}">${state.targets.some((t) => t.species === id) ? `Edit the exception for ${esc(shortName(id))}` : `Make an exception for ${esc(shortName(id))}`}</button>`;

/* ---------- what the rules keep of a species, beside the exceptions ---------- */
/** What is typed in its box. Not saved. It goes by the rules alone, so it answers before the strings are ready. */
let asking = '';
/** The species that is, if any: its name changes with the game language. */
let asked: string | null = null;
/** Left out of the strings last built, as there was no room: the one thing the rules can't tell. */
let noRoom: number[] = [];
function ask(typed: string) {
  const was = asked, s = findSpecies(typed);
  asking = typed; asked = s?.id ?? null;
  renderAll();
  if (s && s.id !== was) announce(`What is kept for ${displayName(s)} is shown below the box.`);
}
function ruledHtml(general: Map<string, General[]>): string {
  const s = asked === null ? findSpecies(asking) : byId.get(asked);
  return `<div class="look ruled" data-key="ruled" id="ruled">
    <div class="combo"><label for="rule-sp">See what's kept for a species</label>
      <input id="rule-sp" role="combobox" aria-expanded="false" aria-controls="rule-l" aria-autocomplete="list" aria-describedby="rule-hint" data-look data-k="speciesName" value="${esc(s ? displayName(s) : asking)}" placeholder="Type a name, e.g. Medicham" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <ul class="suggest" id="rule-l" role="listbox" aria-label="Matching species" hidden></ul></div>
    <p class="hint" data-shint id="rule-hint"></p>
    <div id="rule-out">${s ? ruledFor(s, general) : '<p class="hint">Shows what your rules keep of it in each league, and why, so you can tell whether it needs an exception.</p>'}</div></div>`;
}
function ruledFor(s: SpeciesRow, general: Map<string, General[]>): string {
  if (problemsNow().length) return '<p class="hint">First fix the number marked under PvP keepers.</p>';
  const { dex } = storageForm(s), name = prose(storageForm(s)), asks = asksOf(st(), RANKINGS), cover = covering(dex);
  const buttons = (ids: string[]) => `<div class="row">${[...new Set(ids)].map(exceptionButton).join('')}</div>`;
  if (!asks.dexes.includes(dex) || noRoom.includes(dex)) {
    // One more exception changes nothing for a species that another one leaves alone.
    const leave = cover.filter((t) => t.how === 'leave').map((t) => t.species);
    return `<p><b>${esc(name)} is left alone:</b> ${esc(whyAlone(dex, noRoom))}.</p>${buttons(leave.length ? leave : [s.id])}`;
  }
  const wants = asks.wants.filter((w) => w.dexes.includes(dex)), lines = keptLines(s, wants, general);
  const without = all().leagues.filter((l) => !wants.some((w) => w.rules.some((r) => r.league === l)));
  const why = noneFor(dex).length ? '' : RANKINGS.unranked.includes(dex) ? ": no ranking has it, and it's too weak there" : evolves(dex) ? ': neither it nor anything it evolves into does well enough there' : ": it doesn't do well enough there";
  // Each species has a button of its own: what Marill keeps for Azumarill is changed by an exception for Azumarill.
  const rows = lines.map(({ id, says }) => `<li><p><b>${id === s.id ? '' : 'As '}${esc(nameOf(id))}</b>${says.map((x) => `<span>${esc(x.replace(/^your/, 'Your'))}</span>`).join('')}</p>${exceptionButton(id)}</li>`);
  const others = [...cover.map((t) => t.species), s.id].filter((id) => !lines.some((x) => x.id === id));
  return `${rows.length ? `<p>Kept for PvP:</p><ul class="kept-for">${rows.join('')}</ul>${without.length ? `<p class="hint">Nothing for ${leaguesText(without)}${why}.</p>` : ''}` : `<p>No ${esc(name)} is kept for PvP${esc(whyNone(dex))}.</p>`}
    <p class="hint">${raidText(asks.stars.get(dex))}What is ticked under What to keep stays too.</p>
    ${others.length ? buttons(others) : ''}
    <p class="hint">Is one of yours a keeper? <button type="button" class="link" data-look-check="${esc(s.id)}">Check its IVs</button></p>`;
}
/** To the IV check beside the strings, or to what the strings are waiting for. */
function goCheck(id: string) {
  const rest = document.getElementById('rest') as HTMLDetailsElement | null, s = byId.get(id);
  look(id);
  if (!rest || !s) { const r = $('#result'); r.scrollIntoView({ block: 'start' }); focusQuietly(r); return announce('The IV check comes with the strings, once they are ready.'); }
  rest.open = true;
  $<HTMLInputElement>('#look-sp').value = displayName(s);
  drawLook();
  $('#look').scrollIntoView({ block: 'start' });
  focusQuietly(document.querySelector<HTMLElement>('[data-look-iv]') ?? $('#look-sp'));
}
/** The IVs typed to check, once all three can be read. */
function typedIv(): IV | null {
  const typed = looked!.iv.map((x) => x.trim());
  return typed.some((x) => !/^\d{1,2}$/.test(x) || +x > 15) ? null : typed.map(Number) as unknown as IV;
}
function ivText(dex: number, o: AllOutcome, wants: Wants, raids: KeepStars | undefined): string {
  const iv = typedIv();
  if (!iv) return 'Enter three IVs from 0 to 15.';
  const i = ivIndex(iv), three = starKept(raids, digit(iv[0]), starsOf(iv));
  // Named as in the table below: the form that it is among the best for, which can be another than the one ranked.
  const why = wants.filter((w) => keptFor(w)?.[i]).flatMap((w) => formsOfPick(byId.get(w.id)!).filter((f) => w.rules.some((r) => ruleKeepers(f, r).some((x) => ivIndex(x) === i))).map((f) => formName(f, byId.get(w.id)!))), need = o.needs.find((x) => x.dex === dex);
  if (need?.keep[i] || three) return `✓ ${iv.join('/')} is a keeper${why.length ? ` for PvP, as ${listNames([...new Set(why)])}` : three ? ` for raids: it has 3 stars${raids === 'attack' ? ' and 15 Attack' : ''}` : ', by what you chose under What to keep'}.`;
  return selects(dex, iv, o) ? `${iv.join('/')} isn't a keeper: these strings select it, unless something protects it.` : `${iv.join('/')} isn't a keeper, but looks like one to a search, so the strings leave it. You can transfer it, unless you like it for another reason.`;
}

/** Whether a string selects a Pokémon with nothing special about it. */
const selects = (dex: number, iv: IV, o: AllOutcome) => o.pieces.some((p) => compile(p.core!)(plain(dex, dexInfo(dex), iv, 20)));

/* ---------- other setups ---------- */
type Clashing = { name: string; species: SpeciesRow[]; clashes: Clash[] }[];
let clashMemo: { key: string; hits: Clashing } | null = null;
/** Setups for picked species with keepers that these strings can select, as clashingSetups() finds them between two of those. */
export function clashes(): Clashing {
  if (!made) return [];
  const sorts = shadowsOf(state), others = otherSetups().filter((x) => !x.state.all), key = JSON.stringify([jobKey, others]);
  if (clashMemo?.key === key) return clashMemo.hits;
  const needs = new Map(made.needs.map((x) => [x.dex, x])), none = { keepHundo: false, keepFunctional: false, keepNundo: false };
  const takes = (other: State) => plan(other).entries.some((e) => e.scope.some((d) => { const need = needs.get(d); return need && e.keepers.some((iv) => !need.keep[ivIndex(iv)] && !starKept(need.stars, digit(iv[0]), starsOf(iv))); }));
  const hits = others.flatMap(({ name, state: other }) => {
    const theirs = shadowsOf(other);
    if ((sorts === 'only' && theirs === 'none') || (sorts === 'none' && theirs === 'only')) return [];
    const found = other.targets.flatMap((t): Clash[] => {
      const s = byId.get(t.species);
      if (!s || !takes({ ...other, targets: [t] })) return [];
      return [{ species: s, leagues: [...new Set(t.rules.filter((r) => takes({ ...other, ...none, targets: [{ ...t, rules: [r] }] })).map((r) => r.league))],
        keeps: KEEPS.filter(([k]) => other[k] && !state[k] && takes({ ...other, ...none, [k]: true, targets: [{ ...t, rules: [] }] })).map(([, l]) => l) }];
    });
    return found.length ? [{ name, species: [...new Set(found.map((x) => x.species))], clashes: found }] : [];
  });
  clashMemo = { key, hits };
  return hits;
}
/** Whether a rule keeps all that a top-ranked one does: the same, with as many or more. */
const within = (u: Rule, r: Rule) => Number(r.topN) >= Number(u.topN) && JSON.stringify({ ...r, topN: '' }) === JSON.stringify({ ...u, topN: '' });
/** Exceptions that keep what those do. The general rule for the same league goes on the exception too, as an exception takes its place. */
export function borrowAll(): Borrowed | null {
  const hits = clashes(), general = generalRules(all(), RANKINGS), out: Borrowed = { rules: [], cards: [], from: hits.map((h) => h.name), keeps: [] };
  const usual = (id: string, l: League): Rule[] => (general.get(id) ?? []).filter((g) => g.league === l).map((g) => ({ ...rule(l), topN: String(g.n) }));
  for (const h of hits) {
    const other = otherSetups().find((x) => x.name === h.name)!.state;
    for (const c of h.clashes) {
      for (const [k, label] of KEEPS) if (c.keeps.includes(label) && !out.keeps.includes(k)) out.keeps.push(k);
      for (const t of other.targets.filter((x) => x.species === c.species.id)) {
        const rules = structuredClone(t.rules.filter((r) => c.leagues.includes(r.league)));
        if (!rules.length) continue;
        const i = state.targets.findIndex((x) => x.species === t.species);
        if (i >= 0 && state.targets[i].how) return null; // the player said not to keep it here
        const card = i < 0 ? out.cards.find((x) => x.species === t.species) : undefined, had = i >= 0 ? [...state.targets[i].rules, ...out.rules.filter((x) => x.i === i).map((x) => x.rule)] : card?.rules ?? [];
        const more = [...[...new Set(rules.map((r) => r.league))].filter((l) => !had.some((r) => r.league === l)).flatMap((l) => usual(t.species, l).filter((u) => !rules.some((r) => within(u, r)))), ...rules];
        if (i >= 0) more.forEach((r) => out.rules.push({ i, rule: r })); else if (card) card.rules.push(...more); else out.cards.push({ species: t.species, family: t.family, rules: more });
      }
    }
  }
  return out.rules.length || out.cards.length || out.keeps.length ? out : null;
}

/* ---------- what the player taps and types ---------- */
/** True if it was one of these fields. */
export function onInput(el: HTMLInputElement, composing = false): boolean {
  const a = all(), d = el.dataset;
  if (el.id === 'all-amount') { const to = el.value as Amount; if (to === 'own' && a.amount !== 'own') a.own = { ...numbersOf(a) }; a.amount = to; if (to === 'own') $<HTMLDetailsElement>('#all-own').open = true; page.refresh(true); return true; }
  if (d.allOwn) { a.own = { ...numbersOf(a), [d.allOwn]: el.value.slice(0, 12) }; a.amount = 'own'; $<HTMLSelectElement>('#all-amount').value = 'own'; page.later(); return true; }
  if (el.id === 'all-megas') { a.megas = el.checked; page.refresh(); return true; }
  if (d.allCup) { a.cups = el.checked ? [...a.cups, d.allCup].sort() : a.cups.filter((c) => c !== d.allCup); page.refresh(); return true; }
  if (el.id === 'all-raid') { a.raid = el.value as RaidList; page.refresh(true); return true; }
  if (el.id === 'all-raid-attack') { a.raidAttack = el.checked; page.refresh(); return true; }
  if (d.allSpecial) { const k = d.allSpecial as Special; a.sort = SPECIAL_LABELS.map(([x]) => x).filter((x) => (x === k ? !el.checked : a.sort.includes(x))); page.refresh(); return true; }
  if (el.id === 'all-pastes') { a.pastes = el.value === 'fewer' ? 'fewer' : 'usual'; page.refresh(true); return true; }
  if (el.id === 'ex-find') { finding = el.value; renderAll(); return true; }
  if (d.exStars) { const t = state.targets[+d.exStars]; if (el.value) t.stars = el.value === 'attack' ? 'attack' : el.value === 'true'; else delete t.stars; page.refresh(true); return true; }
  if (d.look !== undefined) {
    if (midWord(el, composing)) return true;
    showSuggestions(el);
    if (el.id === 'rule-sp') { ask(el.value); return true; }
    const s = findSpecies(el.value);
    // With another name half typed, what was found for the last one would be read as being for this one.
    if (s?.id !== looked?.id) { looked = s ? { id: s.id, iv: ['', '', ''] } : null; drawLook(); }
    return true;
  }
  if (d.lookIv) { if (looked) { looked.iv[+d.lookIv] = el.value; drawLook(); } return true; }
  return false;
}
/** True if it was one of these buttons. */
export function onClick(b: HTMLButtonElement): boolean {
  const a = all(), d = b.dataset;
  if (d.allLeague) {
    const l = d.allLeague as League;
    if (a.leagues.includes(l)) withUndo(`${leagueName(l)} is off, so its best are no longer kept.`, () => { state.all = { ...all(), leagues: a.leagues.filter((x) => x !== l) }; });
    else { a.leagues = LEAGUES.filter((x) => x === l || a.leagues.includes(x)); page.refresh(true); }
    return true;
  }
  if (b.id === 'no-pvp') {
    if (noPvp(a)) announce('Nothing is kept for PvP. Tap a league to keep its best again.');
    else withUndo('Nothing is kept for PvP now, except by your exceptions.', () => { state.all = { ...all(), leagues: [], cups: [] }; });
    return true;
  }
  if (d.exHow) {
    const [i, how] = d.exHow.split('|'), t = state.targets[+i];
    if (how === 'rules') delete t.how; else t.how = how as Target['how'];
    page.refresh(true);
    return true;
  }
  if (b.id === 'go-len') { const el = $('#o-len'); el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); return true; }
  if (b.id === 'any-age-ok') { anyAge.add([slot()]); page.refresh(true); $('#result').focus({ preventScroll: true }); return true; }
  if (d.lookCheck) { goCheck(d.lookCheck); return true; }
  if (d.lookAdd) {
    let i = state.targets.findIndex((t) => t.species === d.lookAdd);
    if (i < 0) {
      const usual = byLeague(generalRules(a, RANKINGS).get(d.lookAdd) ?? []);
      i = state.targets.push({ ...blankTarget(), species: d.lookAdd, ...(usual.length ? { rules: usual.map((g) => ({ ...rule(g.league), topN: String(g.n) })) } : {}) }) - 1;
    }
    state.targets.forEach((t, k) => cardOpen.set(t, k === i));
    if (b.closest('#ruled')) { asking = ''; asked = null; } // its card says the rest
    page.refresh(true);
    const at = document.getElementById(`card-h-${i}`);
    at?.scrollIntoView({ block: 'start' }); focusQuietly(at);
    return true;
  }
  return false;
}
