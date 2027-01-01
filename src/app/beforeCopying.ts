/* What the strings can take and what stays, said beside them before they are copied. */
import { displayName, megasOf, SPECIES, storageForm, type SpeciesRow } from '../data';
import { ownLimits, room, sameBest } from './cardNotes';
import { lineNames, listNames, orList, prose, spreadSummary, stageName } from './cardText';
import { changedSinceCopy, keptBy, newGuards } from './copies';
import { onlyThese, tagNames } from './device';
import { $, asIs, esc } from './dom';
import { branchesAt, eventOnly, otherBranches } from './evolve';
import { forAll } from './kind';
import { langNow, shownOwn, shownTerm } from './gameLang';
import { langName } from './i18n';
import { KEEPS, lowerFirst } from './linkSafety';
import { n } from './num';
import type { OptimizeInput } from './optimize';
import { paint } from './paint';
import { daysText, STARS_LABEL } from './options';
import { borrow, byId, clashingSetups, hasMega, strongElsewhere, type Borrowed } from './plan';
import { openId, returning, sharedPending, slot, state, store } from './session';
import { marksKept, offHere, typedToo } from './starts';
import { sameSettings, type Setup } from './setups';
import { BUILT, example, extraTerms, GUARD_LABELS, inLeague, KEEP_STARS, keepsStars, leftOut, looseOr, minCp, OPTIONAL_GUARDS, shadowsOf, SHORT, tidied, typedTerms, type Rule, type Target } from './state';
import { extraCopies, shownPieces, shownUserTerms } from './strings';
import { TYPES } from './translate';

const least = (label: string, v: number) => (v ? `, ${label} ${n(v)}+` : '');
/** Every Pokémon a card's strings select: its own, then what it evolves from ("Azumarill, Marill and Azurill"). */
export function family(t: Target): string[] {
  const s = storageForm(byId.get(t.species)!);
  return [prose(s), ...(t.family ? lineNames(s).earlier.reverse() : [])];
}
/** What a single card's strings take: "Azumarill, Marill and Azurill, except your keepers: the top 100 for Great League". */
function takesOne(t: Target): string {
  const by = new Map<string, string[]>(); // leagues with the same rule share it: "the top 100 for Great League and Ultra League"
  for (const r of t.rules) {
    const what = `${r.mode === 'stats' ? 'IVs within your stat limits' : `the top ${r.topN.trim()}${r.rankBy === 'bulk' ? ' by bulk' : ''}${least('Attack', Number(r.topAtkMin))}`}${least('CP', minCp(r))}`;
    by.set(what, [...new Set([...(by.get(what) ?? []), inLeague(SHORT[r.league])])]);
  }
  const s = byId.get(t.species)!, as = storageForm(s).id === s.id ? '' : `, as ${displayName(s)}`; // a Mega is ranked by its own stats
  return `<b>${esc(listNames(family(t)))}</b>, except your keepers: ${esc(listNames([...by].map(([what, ls]) => `${what} for ${listNames(ls)}`)) + as)}`;
}

/** A list beside the strings names its first few, then how many more: a list that is cut short must never read as complete. All of it is in coverHtml's full. */
const few = (xs: string[], shown = 4) => listNames(xs.length > shown + 1 ? [...xs.slice(0, shown), `${xs.length - shown} more`] : xs);
/** Named first among the protections that are off: the ones players would regret most. The others follow in their usual order. */
const REGRET = ['Favorited', 'Tagged (any tag)', 'Shiny', 'Hundos'];
const worstFirst = (labels: string[]) => [...new Set([...REGRET.filter((l) => labels.includes(l)), ...labels])];

/**
 * What the strings select, and what stays, said once above them. A default protection that is off here is a warning, since the player may expect it.
 */
export function coverHtml(): { sum: string; stays: string; off: string; full: string; out: string } {
  const spread = (r: Rule) => `${SHORT[r.league]}${r.mode === 'stats' ? ' custom' : `${r.topN.trim() === '100' ? '' : ` top ${r.topN.trim()}`}${r.rankBy === 'bulk' ? ' by bulk' : ''}${least('Attack', Number(r.topAtkMin))}`}${least('CP', minCp(r))}`;
  const ts = state.all ? [] : state.targets.filter((t) => byId.has(t.species));
  const each = ts.map((t) => `${esc(displayName(byId.get(t.species)!))} (${esc([...new Set(t.rules.map(spread))].join('; '))})`);
  const named = each.length > 4 ? [...each.slice(0, 4), `${each.length - 4} more`] : each;
  const short = (l: string) => l.replace(/ \(.*\)$/, '');
  const on = [...GUARD_LABELS.filter(([g]) => !state.guardsOff.includes(g)), ...OPTIONAL_GUARDS.filter(([g]) => state.guardsOn.includes(g))].map(([g, l]) => lowerFirst(g === BUILT ? l : short(l)));
  if (keepsStars(state.extraGuards)) on.push(STARS_LABEL);
  const byIvs = KEEPS.filter(([k]) => state[k]).map(([, l]) => lowerFirst(l)); // keepers, so the percentage counts them, unlike the rest
  // Named first: what the player switched on, then the ones an event is often about (a costume or Dynamax day), whose strings then select nothing.
  const chosen = on.filter((l) => l === STARS_LABEL || OPTIONAL_GUARDS.some(([g, o]) => l === lowerFirst(g === BUILT ? o : short(o))));
  const always = (state.all && forAll?.alwaysKept()) || [];
  const first = [...always, ...chosen, ...['shiny', 'shadow', 'costume', 'Dynamax'].filter((l) => on.includes(l))];
  const shown = 4 + chosen.length + always.length;
  // Every optional protection that is off, as a list that names only some reads as all of them. One typed by hand is on too. A usual one that is off has a line of its own (offHere).
  const said = typedToo(state);
  const notKept = [...OPTIONAL_GUARDS.filter(([g]) => !state.guardsOn.includes(g) && !said(g)).map(([, l]) => lowerFirst(short(l))),
    ...(keepsStars(state.extraGuards) || state.all ? [] : [`${STARS_LABEL}${strongElsewhere(state).length ? ' (for raids)' : ''}`])]; // why they matter, for species that are good there
  const names = [...first, ...on.filter((l) => !first.includes(l))];
  // What the search for what stayed leaves out. It has no term for Mega Evolved ones, which would hide every species without a Mega.
  const marked = ['favorited', 'tagged', 'shiny'].filter((l) => on.includes(l)), outs = [...marked, ...on.filter((l) => !marked.includes(l) && l !== 'ever Mega Evolved')];
  const here = offHere(state), off = worstFirst(here.unexpected), asChosen = worstFirst(here.chosen);
  const typed = extraTerms(typedTerms(state.extraGuards)).filter((t) => shownUserTerms.includes(t));
  const written = typed.filter((t) => shownOwn(t) !== t);
  const ownTyped = typed.length ? `<p class="hint">Your own search terms (${asIs(listNames(typed))}) are added ${written.length ? 'too' : 'as you typed them'}, so check that they do what you want. ${written.length ? `So your game understands ${written.length === 1 ? 'it' : 'them'}, ${written.map((t) => `“${asIs(t)}” is written as “${asIs(shownOwn(t))}”`).join(', and ')}. ` : ''}${state.all ? '' : "The percentage doesn't count them."}</p>` : '';
  // Not where every part of it is left out anyway, by a protection or another term: then nothing is lost.
  const lossy = (t: string) => leftOut(t)!.split('&').some((x) => shownPieces.some((p) => !p.split('&').includes(shownOwn(x))));
  const loose = typed.filter((t) => (looseOr(t) || tidied(t)) && !onlyThese.read().has(t) && lossy(t)).map((t) => {
    const out = leftOut(t)!, parts = out.replace(/!/g, '').split('&'), slip = tidied(t);
    return `<div class="evo-ask"><p class="warn">${slip ? `The game may not read “${asIs(t)}” as you mean it, so these strings could still select those Pokémon. Put “&amp;” between terms, and “!” right before each.`
      : `In ${asIs(t)}, the “${/[,;:]/.exec(t)![0]}” means “or”, so these strings can still select Pokémon that match ${parts.length > 2 ? 'only some' : 'just one'} of ${asIs(listNames(parts))}.`}</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">${slip ? `Write it as ${asIs(out)}` : `Leave out every match (${asIs(out)})`}</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
  }).join('');
  const kept = marksKept(state), marks = [...(kept.favorite ? ['favorite'] : []), ...(kept.tag ? ['tag'] : [])];
  const arrive = !state.guardsOff.includes('mega0') && hasMega(state);
  const sort = shadowsOf(state);
  return { out: esc(listNames([...(outs.length ? [`what you protect, as the pastes do (${few(outs)})`] : []), ...(typed.length ? ['what your own search terms leave out'] : [])])),
  sum: `<p>${sort === 'only' ? 'Only Shadow Pokémon: ' : ''}${ts.length === 1 ? takesOne(ts[0]) : `<b>These${ts.some((t) => family(t).length > 1) ? ' and their earlier evolutions' : ''}</b>, except your keepers for each: ${listNames(named)}`}.${sort === 'both' && !said('!shadow') ? ' Shadow Pokémon too.' : ''}</p>`,
  stays: `<p class="hint">${names.length + byIvs.length ? `Always kept: ${esc(few([...names, ...byIvs], shown))}. ` : ''}${notKept.length ? `Not kept: ${listNames(notKept)}. ` : ''}<button type="button" class="link" id="go-keep">Change what to keep</button></p>${ownTyped}${loose}`,
  off: `${off.length ? `<p class="warn">Not protected in this setup: ${esc(few(off))}. Change it under What to keep.</p>` : ''}${asChosen.length ? `<p class="hint">Not kept, as you chose for new setups: ${esc(few(asChosen.map(lowerFirst)))}.</p>` : ''}`,
  full: `<div class="keeps"><h3 class="group">Everything that stays</h3><ul class="tight">
      <li>${state.all ? 'The PvP keepers of every species, by the rules and exceptions you set' : `Keepers for ${each.join(', ')}`}</li>
      ${byIvs.length ? `<li>${esc(listNames(byIvs).replace(/^./, (c) => c.toUpperCase()))}</li>` : ''}
      <li>The ones left to check: non-keepers the search can't tell apart from keepers.</li>
      ${state.catchDays ? '<li>Older catches</li>' : ''}
      ${sort === 'only' ? '<li>Every Pokémon that isn\'t a Shadow</li>' : ''}
      ${names.length ? `<li>Protected: ${esc(listNames(names))}.${state.all ? '' : " The percentage doesn't count these."}</li>` : ''}
      ${arrive ? '<li>Catches that arrive with a Mega Level, as from some raid events: they count as Mega Evolved.</li>' : ''}
      ${typed.length ? `<li>Anything your own search terms leave out (${asIs(listNames(typed))}).${state.all ? '' : " The percentage doesn't count it."}</li>` : ''}</ul>
    <h3 class="group">What isn't protected</h3><ul class="tight">
      <li>Unless you ${marks.length ? `${marks.join(' or ')} them, or ` : ''}turn it on under What to keep: ${esc(listNames([...[...off, ...asChosen].map((l) => lowerFirst(short(l))), ...notKept, 'old Pokémon', 'ones you like for other reasons']))}.</li></ul></div>` };
}

/** What the strings can take that a player may not expect, right where they copy them. What to keep is chosen
 * in one place, under What to keep: here it's only said, with the way there, so the strings stay near the top. */
export function beforeHtml(cover: ReturnType<typeof coverHtml>): string {
  return `<div class="before" id="before" role="group" aria-labelledby="before-h"><h3 id="before-h">What these can transfer</h3>
    ${cover.sum}
    <div class="age"><p>${state.catchDays ? `Only Pokémon caught in the last ${daysText()}.` : 'Pokémon of any age.'}</p>
    <button type="button" class="ghost small" data-days="${state.catchDays ? 0 : 3}" data-wide="Only the last 3 days">${state.catchDays ? 'Any age' : 'Only the last 3 days'}</button></div>
    ${cover.stays}</div>`;
}

/** Evolutions of the same Pokémon that aren't on the list: these strings take their keepers too, and a later string can't bring them
 * back. Those another setup keeps have a warning of their own (clashHtml). Where the same choices would keep nothing more, as for
 * Gallade beside Gardevoir, that is said instead: the best by stats are the same, but a player may want others for its moves. */
export function branchHtml(hits: Clashing): string {
  const on = new Set(state.targets.flatMap((t) => { const r = byId.get(t.species); return r ? [storageForm(r).id] : []; }));
  const said = new Set(hits.flatMap((h) => h.clashes.filter((c) => c.leagues.length).map((c) => c.species.id)));
  const by = new Map<string, { i: number; missing: SpeciesRow[]; same: SpeciesRow[]; some: boolean; own: boolean }>();
  state.targets.forEach((t, i) => {
    const s = byId.get(t.species);
    if (!s || !t.family) return;
    const stored = storageForm(s);
    for (const x of otherBranches(stored)) {
      const pre = branchesAt(stored, x);
      if (!pre || on.has(x.id) || eventOnly(x)) continue;
      const name = stageName(pre), g = by.get(name) ?? { i, missing: [], same: [], some: false, own: false };
      by.set(name, g);
      if (said.has(x.id)) { g.some = true; continue; }
      g.own ||= ownLimits(t);
      // Several cards can share Eevee: its best for Umbreon are kept only if they are for the leagues of every one of them.
      if (!sameBest(t, x)) { g.same = g.same.filter((y) => y !== x); if (!g.missing.includes(x)) g.missing.push(x); g.i = i; } else if (!g.missing.includes(x) && !g.same.includes(x)) g.same.push(x);
    }
  });
  const add = (i: number, xs: SpeciesRow[]) => (xs.length <= room() ? ` <button type="button" class="ghost small" data-evo-add="${i}|${xs.map((x) => x.id).join(',')}">Add ${xs.length === 1 ? esc(displayName(xs[0])) : `all ${xs.length}`}</button>` : '');
  return [...by].map(([pre, { i, missing, same, some, own }]) => {
    const one = missing.length === 1, many = some ? `${missing.length} of its other evolutions` : `its ${missing.length} other evolutions`, it = same.length === 1 ? 'it' : 'them';
    return `${missing.length ? `<p class="warn">${esc(pre)}'s best for ${missing.length > 3 ? many : esc(orList(missing.map(prose)))} ${one ? "isn't" : "aren't"} protected. If you want any, add ${one ? 'it' : 'them'} before you transfer.${add(i, missing)}</p>` : ''}${
      same.length ? `<p class="${own ? 'warn' : 'hint'} same-best">These strings also keep ${esc(pre)}'s top-ranked IVs for ${esc(orList(same.map(prose)))}, as they are among the ones kept here. ${own
        ? `But you set limits of your own, and moves and typing can call for others there. If so, add ${it} with those before you transfer.` : `Moves and typing can make others worth keeping, so if you choose IVs for certain matchups, add ${it} with your own.`}${add(i, same)}</p>` : ''}`;
  }).join('');
}

/** What the settings on screen keep, to compare with what was copied. */
export const keptNow = () => keptBy(state, forAll?.RANKED_ON);
/** Strings live on in the game, in its saved searches: says when these keep more or other Pokémon than the ones copied did. */
export function changedCopyHtml(): string {
  const changed = changedSinceCopy(slot(), keptNow());
  const inUse = (g: string) => !state.guardsOff.includes(g) && (g !== 'mega0' || hasMega(state));
  const late = newGuards(returning).filter(inUse);
  const label = (gs: readonly string[]) => esc(listNames(GUARD_LABELS.filter(([g]) => gs.includes(g)).map(([, l]) => lowerFirst(l.replace(/ \(.*\)$/, '')))));
  const added = changed?.added.filter((g) => inUse(g) && !late.includes(g)) ?? [];
  if (!changed && !late.length) return '';
  return `<div class="note-ask" id="changed-copy"><p>${changed?.ranks ? '<b>The rankings are newer than when you copied these strings</b>, so other species or IVs may be kept now. ' : changed ? `<b>You changed what these strings keep since you copied them.</b>${added.length ? ` They now protect Pokémon that match: ${label(added)}.` : ''} ` : ''}${
    late.length ? `<b>Protections were added recently</b>, for Pokémon that match: ${label(late)}. ` : ''}If you saved ${state.all ? 'strings from this setup' : `strings for ${state.targets.length > 1 ? 'these species' : 'this species'}`} in the game, save these instead.</p><div class="row"><button type="button" class="ghost small" id="changes-seen">Got it</button></div></div>`;
}

type Clashing = ReturnType<typeof clashingSetups>;
/** The untouched example is nobody's setup: it has nothing to protect here. */
export const otherSetups = (): Setup[] => (store?.setups ?? []).filter((x) => (sharedPending || x.id !== openId) && !(state.all && !x.typed && sameSettings(x.state, example())));
/** The other setups here whose keepers these strings can select. */
export const clashesNow = (): Clashing => (state.all ? forAll?.clashes() ?? [] : clashingSetups(state, otherSetups()));
/** What “Protect them here too” adds, if it fits. */
export const borrowNow = (hits?: Clashing) => (state.all ? forAll?.borrowAll() ?? null : borrow(state, otherSetups(), hits));
/** What that button adds, said before it is tapped: each rule as its card will show it, as two for one league can differ in any setting. */
function borrowText({ rules, cards, keeps }: Borrowed, whose: string): string {
  const by = new Map<string, string[]>();
  for (const [id, r] of [...rules.map(({ i, rule }) => [state.targets[i].species, rule] as const), ...cards.flatMap((t) => t.rules.map((r) => [t.species, r] as const))])
    by.set(id, [...(by.get(id) ?? []), spreadSummary(r)]);
  const each = [...by].map(([id, rs]) => `${displayName(byId.get(id)!)} (${rs.join('; ')})`), on = KEEPS.filter(([k]) => keeps.includes(k)).map(([, l]) => l);
  return `To protect them too, ${[...(each.length ? [`add ${whose} rules for ${few(each, 3)}`] : []), ...(on.length ? [`turn on ${listNames(on)} for every species here`] : [])].join(', and ')}.`;
}
/** Said once they are added. The other setups stay as they are, and one can still take what is kept here: its own warning shows only once it is open. */
export function borrowedText(from: string[]): string {
  const still = otherSetups().filter((x) => !state.all && from.includes(x.name) && clashingSetups(x.state, [{ name: '', state }], false).length).map((x) => `“${x.name}”`);
  return `This setup now protects them too.${still.length ? ` ${few(still, 2)} ${still.length === 1 ? "hasn't changed: its" : "haven't changed: their"} strings can still select keepers from this one.` : ''}`;
}
/** Another setup here keeps some of these Pokémon too, for other leagues (Flareon) or for another evolution (Jolteon, which shares
 * Eevee): these strings select its keepers. */
export function clashHtml(hit: Clashing): string {
  if (!hit.length) return '';
  const first = (xs: string[]) => listNames(xs.length > 3 ? [...xs.slice(0, 3), `${xs.length - 3} more`] : xs);
  const names = hit.map((x) => `“${esc(x.name)}” (${esc(first(x.species.map(displayName)))})`);
  const single = hit.length === 1, whose = single ? 'its' : 'their', add = borrowNow(hit);
  const why = `Your ${single ? 'setup' : 'setups'} ${first(names)} also ${single ? 'keeps' : 'keep'} some of these Pokémon, and these strings don't protect ${whose} keepers.`;
  if (!add) return `<p class="warn" id="clash">${why} There's no room here for all ${whose} rules. To protect them too, put everything you keep for ${esc(few([...new Set(hit.flatMap((x) => x.species))].map(displayName), 3))} in one setup.</p>`;
  // A species that is new here is sorted from then on, not only protected: that is said at full size.
  return `<div class="note-ask"><p class="warn" id="clash">${why}</p><p id="clash-fix">${esc(borrowText(add, whose))}${
    add.cards.length ? ` These strings will then also select ${esc(few([...new Set(add.cards.map((t) => displayName(byId.get(t.species)!)))], 3))}, except those keepers.` : ''}</p>
    <div class="row"><button type="button" id="protect-too" aria-describedby="clash-fix">Protect them here too</button></div></div>`;
}

/** What a tag can't be named beside these strings: how the page says it, and what the tag search looks for. */
type Risk = { html: string; finds: string[] };
/**
 * Search words ("!shiny", "galar", "!@special"), as the game shows them. The 18 types, which the strings use after "@3", are one entry,
 * '@type', and so are Pokédex numbers left out ("!6"), '@number': one by one they would bury the rest. Numbers come with the types, needed
 * yet or not, so that a new species doesn't bring the question back. A broken term finds less, so numbers, stars and ranges without "!" can't
 * take more than they should; with "!" they can ("!4*").
 */
export function tagRisks(texts: readonly string[]): Map<string, Risk> {
  const terms = [...new Set(texts.flatMap((x) => x.split(/[&|,;:]/)).map((x) => x.trim().toLowerCase()))];
  const name = (t: string) => t.replace(/^!?(@\d?)?/, '');
  const slots = terms.filter((t) => /^!@3\D/.test(t)), types = slots.length === TYPES.length ? slots.map((t) => t.slice(3)) : [];
  const risks = new Map<string, Risk>();
  for (const t of terms) {
    const x = name(t);
    if (!(types.length && slots.includes(t)) && (/^[^\d@#+*-][^\d@#*]*$/.test(x) || (/^![^#]/.test(t) && x && !/^\d+$/.test(x)))) risks.set(x, { html: asIs(x), finds: [x.replace(/^(\d+)\D.*$/, '$1')] }); // "4*" is looked for as "#4": whether "*" works after "#" isn't known
  }
  if (types.length) risks.set('@type', { html: `any type (such as ${asIs(types[types.length - 1])})`, finds: types });
  const left = terms.find((t) => /^!\d+$/.test(t)) ?? (types.length ? terms.find((t) => /^\d+$/.test(t)) ?? '25' : null);
  if (left) risks.set('@number', { html: `any number (such as ${asIs(name(left))})`, finds: [...'123456789'] }); // "#1" finds every tag that starts with 1
  return risks;
}
/** Every word the strings can have, whatever the settings, stars, and a number to stand for all. A new protection is in it by itself.
 * The words for forms are written out, as finding them takes a look at every species: a test does that, and fails if one is missing. */
export const EVERY_TERM = [...GUARD_LABELS, ...OPTIONAL_GUARDS].map(([t]) => t).concat('alola', 'galar', 'hisui', 'paldea', 'male', 'female', 'xs', 'xl', KEEP_STARS, '!183');
/**
 * The full list, for the question "Which tag names should I avoid?": the same whatever is chosen, as a player who has read it once
 * won't expect it to change. Only terms the player typed (own) add to it.
 */
export function everyTagRisk(own: string): Map<string, Risk> {
  const all = tagRisks([...EVERY_TERM.map(shownTerm), own]);
  for (const t of all.get('@type')!.finds) all.delete(t); // a form's "!ghost" is one of "any type"
  return all;
}
export const risksHtml = (risks: Iterable<Risk>) => [...risks].map((r) => r.html).join(', ');
/** "Shiny" breaks "!shiny" too (device test, Dec 2026). Said with one of the player's own words; nothing for a language without capitals. */
export function capitalsHtml(risks: Iterable<Risk>): string {
  const word = [...risks].flatMap((r) => r.finds).find((x) => x[0].toUpperCase() !== x[0]);
  return word ? `With capitals too: “${asIs(word[0].toUpperCase() + word.slice(1))}” is just as risky as “${asIs(word)}”.` : '';
}
/** What the strings could take with such a tag. A number is what holds the keepers of a species apart ("!183,0-3attack…"). */
export const couldLose = (risks: Risk[]) => `Pokémon you want to keep${risks.some((r) => r.finds.includes('1')) ? ', even your PvP keepers' : ''}`;
/** The search for tags with these names. */
const tagSearch = (risks: Iterable<Risk>) => [...new Set([...risks].flatMap((r) => r.finds))].map((x) => `#${x}`).join(',');
/** What that search finds and misses. */
export const TAG_SEARCH_NOTE = `this search finds Pokémon with such a tag. It also finds longer names that aren't listed above, such as “${asIs('shiny trades')}” or “${asIs('100 IV')}”, which are fine. It misses tags no Pokémon has, which are just as risky, so look for those in your list of tags.`;

/** The search for all of them, which the button in that question copies: it needs no strings on the page. */
export let fullTagSearch = '';
/** The full list, in that question. What the question says without it is in index.html. */
export function renderTagNames() {
  const risks = [...everyTagRisk(shownOwn(state.extraGuards)).values()], lang = langNow(), capitals = capitalsHtml(risks);
  fullTagSearch = tagSearch(risks);
  paint($('#every-tag-name'), `<p><b>All the names to avoid${lang === 'english' ? '' : `, for a game in ${esc(langName(lang))}`}:</b> <span class="names">${risksHtml(risks)}</span></p>
    ${capitals && `<p>${capitals}</p>`}
    <p><b>To check your tags:</b> ${TAG_SEARCH_NOTE}</p>
    <div class="row"><button type="button" class="ghost small" id="copy-every-tag">Copy tag search</button></div>`);
}

/** Those among them the player hasn't been asked about. */
export const tagsToAsk = (texts: readonly string[]): [string, Risk][] => [...tagRisks(texts)].filter(([w]) => !tagNames.read().has(w));

/**
 * A tag with the name of a search word breaks that word: with an "AdventureEffect" tag, even on no Pokémon, "!adventureeffect"
 * left none of them out, and tags named "special", like a type or like a number broke "!@special", "!@3fairy" and "!183", and "4*" broke "!4*". Ones named
 * "special trades", "@special" or "3fairy" did no harm (device tests, Dec 2026). The page can't see the player's tags and no string can work
 * around one, so it asks, once for each name. It asks in place of the Copy button that was tapped: that can't be missed, and takes no
 * room before or after. The tag search is quicker than reading the game's list of tags. It finds every tag that starts with a name
 * ("#sie" finds "sieve"), and nothing for a name no tag starts with, but it misses empty tags.
 */
export function tagNamesHtml(i: number): string {
  const ask = tagsToAsk(shownPieces).map(([, r]) => r), one = ask.length === 1 && ask[0].finds.length === 1, capitals = capitalsHtml(ask);
  extraCopies[3] = tagSearch(ask);
  return `<div id="tag-names" tabindex="-1" role="group" aria-labelledby="tag-names-q" aria-describedby="tag-names-w"><p id="tag-names-q"><b class="warn">Not copied yet.</b> <b>Do you have a tag in the game with ${one ? 'this name' : 'one of these names'}?</b></p>
      <div id="tag-names-w"><p class="names">${risksHtml(ask)}</p>
      ${capitals && `<p>${capitals}</p>`}
      <p><b>If you do, rename or delete it first.</b> With that tag, these strings could transfer ${couldLose(ask)}.</p>
      <p class="hint"><b>Quick check:</b> ${TAG_SEARCH_NOTE} For the names other settings add, see <a href="#tags-to-avoid">Which tag names should I avoid?</a></p></div>
      <div class="row"><button type="button" class="ghost small" data-xcopy="3">Copy tag search</button></div>
      <button type="button" class="copy" data-tags-ok="${i}">No such tag: copy</button></div>`;
}

/**
 * Species with two Megas (Charizard, Raichu, Mewtwo): "mega0" still finds one that has done only one of them, and "!" doesn't
 * work on Mega Levels, so no string can leave those out. Says so, with a search that finds them so they can be protected by hand.
 */
export function twoMegasHtml(entries: Pick<OptimizeInput['entries'][number], 'scope' | 'formTerms'>[], dexes: number[], tr: (t: string) => string): string {
  const two = state.guardsOff.includes('mega0') ? [] : dexes.filter((d) => entries.some((e) => e.scope.includes(d) && megasOf(d, e.formTerms ?? []).length > 1));
  if (!two.length) return '';
  const each = two.map((d) => displayName(SPECIES.find((s) => s.dex === d)!)), names = listNames(each);
  extraCopies[2] = tr(`${two.join(',')}&mega1,mega2,mega3,mega4`);
  const kept = marksKept(state), how = kept.favorite ? 'favorite the ones it finds' : kept.tag ? 'give the ones it finds a tag' : 'turn on Favorited under What to keep, then favorite the ones it finds';
  return `<div class="warn" id="two-megas"><p><b>First: have you ever Mega Evolved ${esc(orList(each))}?</b> Paste this search, then ${how}, or these strings could transfer ${two.length > 1 ? 'them' : 'it'}. Do it again after each new Mega Evolution.</p>
      <div class="beside"><button type="button" class="ghost small" data-xcopy="2">Copy Mega search</button><details class="why"><summary>Why, and the search</summary><p>${esc(names)} ${two.length > 1 ? 'each have' : 'has'} two Megas, and these strings can still select one that has done only one of them. Once the ones it finds are protected, the strings leave them alone.</p>
      <code translate="no" class="mini">${esc(extraCopies[2])}</code></details></div></div>`;
}
