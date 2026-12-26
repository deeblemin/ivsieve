/* What the strings can take and what stays, said beside them before they are copied. */
import { displayName, megasOf, SPECIES, storageForm, type SpeciesRow } from '../data';
import { room } from './cardNotes';
import { lineNames, listNames, orList, prose } from './cardText';
import { changedSinceCopy, keptBy, newGuards } from './copies';
import { onlyThese, tagNames } from './device';
import { $, asIs, esc } from './dom';
import { eventOnly, laterForms, otherBranches } from './evolve';
import { langNow, shownOwn, shownTerm } from './gameLang';
import { langName } from './i18n';
import { lowerFirst } from './linkSafety';
import { n } from './num';
import type { OptimizeInput } from './optimize';
import { paint } from './paint';
import { daysText, STARS_LABEL } from './options';
import { byId, clashingSetups, hasMega, strongElsewhere } from './plan';
import { openId, returning, sharedPending, slot, state, store } from './session';
import { marksKept, offHere, typedToo } from './starts';
import { BUILT, extraTerms, GUARD_LABELS, inLeague, KEEP_STARS, keepsStars, leftOut, looseOr, minCp, OPTIONAL_GUARDS, shadowsOf, SHORT, tidied, typedTerms, type Rule, type Target } from './state';
import { extraCopies, shownPieces, shownUserTerms } from './strings';
import { TYPES } from './translate';

const least = (label: string, v: number) => (v ? `, ${label} ${n(v)}+` : '');
/** Every Pokémon a card's strings select: its own, then what it evolves from ("Azumarill, Marill and Azurill"). */
function family(t: Target): string[] {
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
export function coverHtml(): { sum: string; stays: string; off: string; full: string } {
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
  // Every optional protection that is off, as a list that names only some reads as all of them. One typed by hand is on too. A usual one that is off has a line of its own (offHere).
  const said = typedToo(state);
  const notKept = [...OPTIONAL_GUARDS.filter(([g]) => !state.guardsOn.includes(g) && !said(g)).map(([, l]) => lowerFirst(short(l))),
    ...(keepsStars(state.extraGuards) ? [] : [`${STARS_LABEL}${strongElsewhere(state).length ? ' (for raids)' : ''}`])]; // why they matter, for species that are good there
  const names = [...first, ...on.filter((l) => !first.includes(l))];
  const here = offHere(state), off = worstFirst(here.unexpected), asChosen = worstFirst(here.chosen);
  const typed = extraTerms(typedTerms(state.extraGuards)).filter((t) => shownUserTerms.includes(t));
  const written = typed.filter((t) => shownOwn(t) !== t);
  const ownTyped = typed.length ? `<p class="hint">Your own search terms (${asIs(listNames(typed))}) are added ${written.length ? 'too' : 'as you typed them'}, so check that they do what you want. ${written.length ? `So your game understands ${written.length === 1 ? 'it' : 'them'}, ${written.map((t) => `“${asIs(t)}” is written as “${asIs(shownOwn(t))}”`).join(', and ')}. ` : ''}The percentage doesn't count them.</p>` : '';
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
  return { sum: `<p>${sort === 'only' ? 'Only Shadow Pokémon: ' : ''}${ts.length === 1 ? takesOne(ts[0]) : `<b>These${ts.some((t) => family(t).length > 1) ? ' and their earlier evolutions' : ''}</b>, except your keepers for each: ${listNames(named)}`}.${sort === 'both' && !said('!shadow') ? ' Shadow Pokémon too.' : ''}</p>`,
  stays: `<p class="hint">${names.length ? `Always kept: ${esc(few(names, shown))}. ` : ''}${notKept.length ? `Not kept: ${listNames(notKept)}. ` : ''}<button type="button" class="link" id="go-keep">Change what to keep</button></p>${ownTyped}${loose}`,
  off: `${off.length ? `<p class="warn">Not protected in this setup: ${esc(few(off))}. Change it under What to keep.</p>` : ''}${asChosen.length ? `<p class="hint">Not kept, as you chose for new setups: ${esc(few(asChosen.map(lowerFirst)))}.</p>` : ''}`,
  full: `<div class="keeps"><h3 class="group">Everything that stays</h3><ul class="tight">
      <li>Keepers for ${each.join(', ')}</li>
      <li>The ones left to check: non-keepers the search can't tell apart from keepers.</li>
      ${state.catchDays ? '<li>Older catches</li>' : ''}
      ${sort === 'only' ? '<li>Every Pokémon that isn\'t a Shadow</li>' : ''}
      ${names.length ? `<li>Protected: ${esc(listNames(names))}. The percentage doesn't count these.</li>` : ''}
      ${arrive ? '<li>Catches that arrive with a Mega Level, as from some raid events: they count as Mega Evolved.</li>' : ''}
      <li>Not protected unless you ${marks.length ? `${marks.join(' or ')} them, or ` : ''}turn it on under What to keep: ${esc(listNames([...[...off, ...asChosen].map((l) => lowerFirst(short(l))), ...notKept, 'old Pokémon', 'ones you like for other reasons']))}.</li></ul></div>` };
}

/** What the strings can take that a player may not expect, right where they copy them. What to keep is chosen
 * in one place, under What to keep: here it's only said, with the way there, so the strings stay near the top. */
export function beforeHtml(cover: ReturnType<typeof coverHtml>): string {
  return `<div class="before" id="before" role="group" aria-labelledby="before-h"><h3 id="before-h">What these can transfer</h3>
    ${cover.sum}
    <div class="age"><p>${state.catchDays ? `Only Pokémon caught in the last ${daysText()}.` : 'Pokémon of any age.'}</p>
    <button type="button" class="ghost small" data-days="${state.catchDays ? 0 : 3}">${state.catchDays ? 'Any age' : 'Only the last 3 days'}</button></div>
    ${cover.stays}</div>`;
}

/** Evolutions of the same Pokémon that aren't on the list: these strings take their keepers too, and a later string can't bring them back. */
export function branchHtml(): string {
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
export function changedCopyHtml(): string {
  const changed = changedSinceCopy(slot(), keptBy(state));
  const inUse = (g: string) => !state.guardsOff.includes(g) && (g !== 'mega0' || hasMega(state));
  const late = newGuards(returning).filter(inUse);
  const label = (gs: readonly string[]) => esc(listNames(GUARD_LABELS.filter(([g]) => gs.includes(g)).map(([, l]) => lowerFirst(l.replace(/ \(.*\)$/, '')))));
  const added = changed?.added.filter((g) => inUse(g) && !late.includes(g)) ?? [];
  if (!changed && !late.length) return '';
  return `<div class="note-ask" id="changed-copy"><p>${changed ? `<b>You changed what these strings keep since you copied them.</b>${added.length ? ` They now protect Pokémon that match: ${label(added)}.` : ''} ` : ''}${
    late.length ? `<b>Protections were added recently</b>, for Pokémon that match: ${label(late)}. ` : ''}If you saved strings for ${state.targets.length > 1 ? 'these species' : 'this species'} in the game, save these instead.</p><div class="row"><button type="button" class="ghost small" id="changes-seen">Got it</button></div></div>`;
}

/** Another setup here keeps some of these Pokémon too, for other leagues (Flareon) or for another evolution (Jolteon, which shares
 * Eevee): these strings select its keepers. */
export function clashHtml(): string {
  const others = (store?.setups ?? []).filter((x) => sharedPending || x.id !== openId);
  const hit = clashingSetups(state, others);
  if (!hit.length) return '';
  const first = (xs: string[]) => listNames(xs.length > 3 ? [...xs.slice(0, 3), `${xs.length - 3} more`] : xs);
  const names = hit.map((x) => `“${esc(x.name)}” (${esc(first(x.species.map(displayName)))})`);
  const all = [...new Set(hit.flatMap((x) => x.species))], what = all.length > 3 ? 'those species' : esc(listNames(all.map(displayName)));
  const listed = all.some((s) => state.targets.some((t) => t.species === s.id)); // then adding it isn't the way: its card needs the rest
  return `<p class="warn" id="clash">Your ${hit.length === 1 ? 'setup' : 'setups'} ${first(names)} also ${hit.length === 1 ? 'keeps' : 'keep'} some of these Pokémon, and these strings don't protect ${hit.length === 1 ? 'its' : 'their'} keepers. To protect them too, ${listed ? `put everything you keep for ${what} in one setup` : `add ${what} to this setup, with the same leagues`}.</p>`;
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
export function twoMegasHtml(entries: OptimizeInput['entries'], dexes: number[], tr: (t: string) => string): string {
  const two = state.guardsOff.includes('mega0') ? [] : dexes.filter((d) => entries.some((e) => e.scope.includes(d) && megasOf(d, e.formTerms ?? []).length > 1));
  if (!two.length) return '';
  const names = listNames(two.map((d) => displayName(SPECIES.find((s) => s.dex === d)!)));
  extraCopies[2] = tr(`${two.join(',')}&mega1,mega2,mega3,mega4`);
  const kept = marksKept(state), how = kept.favorite ? 'favorite the ones it finds' : kept.tag ? 'give the ones it finds a tag' : 'turn on Favorited under What to keep, then favorite the ones it finds';
  return `<div class="warn" id="two-megas"><p><b>First: have you Mega Evolved ${two.length > 1 ? 'any of these' : 'one'}?</b> Paste this search, then ${how}, or these strings could transfer ${two.length > 1 ? 'them' : 'it'}. Do it again after each new Mega Evolution.</p>
      <div class="beside"><button type="button" class="ghost small" data-xcopy="2">Copy Mega search</button><details class="why"><summary>Why, and the search</summary><p>${esc(names)} ${two.length > 1 ? 'each have' : 'has'} two Megas, and these strings can still select one that has done only one of them. Once the ones it finds are protected, the strings leave them alone.</p>
      <code translate="no" class="mini">${esc(extraCopies[2])}</code></details></div></div>`;
}
