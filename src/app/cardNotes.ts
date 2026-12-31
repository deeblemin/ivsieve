/* What a card says of the Pokémon's evolutions, with the buttons to add them, and the questions asked before strings are built. */
import { displayName, genderOf, kindsOf, pickedForms, SPECIES, storageForm, type SpeciesRow } from '../data';
import { capFacts, levelText, lineNames, listNames, notFrom, orList, prose, spreadsFor, stageName, stagesText, topRules, usableAsIs } from './cardText';
import { onlyThese, underCap } from './device';
import { asIs, esc } from './dom';
import { askLeagues, branchesAt, earlierStages, eventOnly, laterForms, otherBranches, shortOfCap, withMegas } from './evolve';
import { n } from './num';
import { byId, keptAlready } from './plan';
import { state } from './session';
import { CAPS, inLeague, leftOut, MAX_EXCEPTIONS, MAX_TARGETS, onlyTerms, SHORT, starsApart, turnedAround, type League, type Target } from './state';

/** Cards that still fit on the list. */
export const room = () => Math.max(0, (state.all ? MAX_EXCEPTIONS : MAX_TARGETS) - state.targets.length);
/** Whether x's best are among the IVs kept here already (Gallade beside Gardevoir): its top list for each of this card's leagues, without a
 * Min Attack, as long as the one here, or 100 where this card has stat limits. A Min Attack or limits here can leave some of them out. */
export const sameBest = (t: Target, x: SpeciesRow) => keptAlready(state, { species: x.id, family: true, rules: spreadsFor(x, t.rules).rules.map((r) => (r.mode === 'stats' ? { ...r, mode: 'top', topN: '100', rankBy: 'product' } : r)) });
/** Whether the player picks IVs on this card by more than a rank: then those for a related species may well be others, whatever its stats. */
export const ownLimits = (t: Target) => t.rules.some((r) => r.mode === 'stats' || Number(r.topAtkMin) > 0);
/** Up to three evolutions get a button each; Eevee's eight are named only. */
const EVO_BUTTONS = 3;
/** Up to this many evolutions and their Megas get their own buttons (Ralts: Gardevoir and Gallade, each with its Mega, and Kirlia). */
const PICK_BUTTONS = 6;
/** Species the player replaced with all their evolutions this visit: no nudge to add them back. */
export const sortedAsEvolutions = new Set<string>();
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

/** Under the species: what it evolves into, with a way to switch. */
export function evoHtml(i: number): string {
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
      return `<p>${name} evolves into ${names} (${also}), so the IVs below are for ${name} as it is, with its own stats.</p>`;
    }
    const choices = evoChoices(s);
    const many = choices.length > PICK_BUTTONS && choices.filter((x) => !x.mega).length > EVO_BUTTONS;
    const mega = choices.some((x) => x.mega) ? ' or its Mega' : '';
    return `<p>${name} evolves into ${later.length > EVO_BUTTONS ? `${later.length} Pokémon (${names})` : names}. The IVs below use ${name}'s own stats. Sorting for an evolution${mega}?${many ? ' Type it in the box above.' : ''}</p><div class="row">${pickButtons(i, choices, 'Use', 'ghost small')}${sortAllButton(i, choices, 'ghost small')}</div>`;
  }
  return '';
}

/** Under what is ticked for the leagues, as it depends on them: that it can't reach the cap of one. */
export function capHtml(i: number): string {
  const t = state.targets[i], s = byId.get(t.species), later = s ? laterForms(s) : [];
  return s && (!later.length || notListed(later).length < later.length) ? capFacts(s, t.rules) : '';
}

/** What a player sorting for this species' evolution might mean and hasn't listed yet: each evolution and its Megas.
 * A Mega and its regular form each count as listed only by themselves, since their spreads come from their own stats. */
export function evoChoices(s: SpeciesRow): SpeciesRow[] {
  const ids = new Set(state.targets.map((t) => t.species));
  return withMegas(laterForms(s)).filter((x) => !ids.has(x.id));
}

/** Of these species, those not on the list yet (as stored: a Mega counts as its regular form). */
function notListed(xs: readonly SpeciesRow[]): SpeciesRow[] {
  const on = new Set(state.targets.flatMap((t) => { const r = byId.get(t.species); return r ? [storageForm(r).id] : []; }));
  return xs.filter((x) => !on.has(x.id));
}

/** The note under the species: its words, then any Add buttons (a closed card shows only the buttons). */
export function famText(i: number): string {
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
  const preName = pre ? esc(stageName(pre)) : ''; // "Burmy" for all its cloaks
  // Only one gender evolves into some (female Snorunt into Froslass). The search can't keep IVs apart by gender
  // within one Pokedex number cheaply, so both are judged alike: safe, a few more to look through.
  const needs = !genderOf(stored) && stored.needs;
  const covers = `Also covers ${esc(listNames(nearest))}: ${earlier.length === 1 ? 'it keeps its' : 'they keep their'} IVs when ${earlier.length === 1 ? 'it evolves' : 'they evolve'}.${needs && preName ? ` Only ${needs} ${preName} evolve into ${esc(prose(stored))}, and ${needs === 'female' ? 'male' : 'female'} ones are judged as ${esc(prose(stored))} too, so a few more stay for you to check.` : ''}`;
  // What else those earlier ones can become, and isn't on the list: an IV good only for that is not protected here.
  const onList = new Set(state.targets.map((x) => storageForm(byId.get(x.species) ?? stored).id));
  const others = otherBranches(stored).filter((x) => !onList.has(x.id));
  const otherMegas = withMegas(otherBranches(stored)).filter((x) => x.mega && !listedIds.has(x.id));
  const same = preName ? others.filter((x) => sameBest(t, x)) : [], apartFrom = [...others.filter((x) => !same.includes(x)).map(prose), ...otherMegas.map(displayName)].map(esc);
  const become = !others.length ? '' : ` ${esc(stageName(branchesAt(stored, others[0]) ?? stored))} can also become ${orList(others.map((x) => `${esc(prose(x))}${eventOnly(x) ? ' (only during some events)' : ''}`))}.`;
  const branch = same.length ? `${become} Its best IVs for ${orList(same.map((x) => esc(prose(x))))} are among those kept here: add ${same.length === 1 ? 'it' : 'them'} only to keep others too, for ${same.length === 1 ? 'its' : 'their'} own moves or matchups.${
    apartFrom.length ? ` Its best IVs for ${orList(apartFrom)} aren't protected unless you add ${apartFrom.length === 1 ? 'it' : 'them'}.` : ''}` : others.length && preName ? `${become} Its best IVs for ${others.length === 1 ? 'that' : 'those'}${otherMegas.length ? ` or ${otherMegas.length === 1 ? 'its Mega' : 'their Megas'}` : ''} aren't protected unless you add ${others.length + otherMegas.length === 1 ? 'it' : 'them'}.` : '';
  // The earlier ones are ranked as this one: their own best (to use them as they are) isn't protected.
  const stages = [...regular, ...earlierStages(stored).filter((x) => !onList.has(x.id) && !sortedAsEvolutions.has(x.id))];
  const adds = addsHtml(i, s, stages, [...ownMegas, ...(preName ? withMegas(others).filter((x) => !listedIds.has(x.id)) : [])], megaText + branch);
  return stays + megaNote + groupNote + (earlier.length ? covers + adds : `${notFrom(stored)}${adds}`);
}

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

/* ---------- questions the strings wait for ---------- */
/** Extra terms without a "!", which select only what they find: asked about before any string is written with them. */
export const onlyAsks = () => onlyTerms(state.extraGuards).filter((t) => !onlyThese.read().has(t));
export function onlyHtml(asks: string[]): string {
  return asks.map((t) => {
    const out = leftOut(t), meant = turnedAround(t);
    if (meant) return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude. Without the “!” it already leaves out Pokémon that ${meant === 'buddy0' ? 'have ever been your buddy' : 'have a second charged attack'}. With it, the strings would select <b>only</b> those.${state.guardsOff.includes(meant) ? '' : ' They are also kept under What to keep, so the strings would find nothing.'}</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">Leave them out (${asIs(meant)})</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
    if (starsApart(t)) return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude. The game can't read a range of stars, so the strings could select those Pokémon.</p>
      <div class="row"><button type="button" data-only-out="${esc(t)}">Leave them out (${asIs(out!)})</button><button type="button" class="ghost" data-only-ok="${esc(t)}">Keep it as typed</button></div></div>`;
    return `<div class="evo-ask"><p class="warn">You added <code translate="no">${esc(t)}</code> to the terms to exclude${out ? ', without a “!”' : ''}. The strings would then select <b>only</b> the Pokémon it finds, and leave out all others.</p>
      <div class="row">${out ? `<button type="button" data-only-out="${esc(t)}">Leave them out (${asIs(out)})</button>` : ''}<button type="button" class="ghost" data-only-ok="${esc(t)}">Sort only those</button></div>${out ? '' : '<p class="hint">The game ignores “!” on this kind of term, so it can\'t be left out.</p>'}</div>`;
  }).join('');
}

/** Species whose strings wait for a tap: they can still evolve and can't reach a league's cap. */
export function underCapAsks(): { i: number; s: SpeciesRow; leagues: League[] }[] {
  const ok = underCap.read();
  return state.targets.flatMap((t, i) => {
    const s = byId.get(t.species);
    // With one of its evolutions on the list too, this one is clearly meant as it is.
    const later = s ? laterForms(s) : [];
    const leagues = s && notListed(later).length === later.length ? askLeagues(s, t.rules).filter((l) => !ok.has(`${s.id}|${l}`)) : [];
    return s && leagues.length ? [{ i, s, leagues }] : [];
  });
}

export function underCapHtml(asks: ReturnType<typeof underCapAsks>): string {
  return asks.map(({ i, s, leagues }) => {
    const name = esc(prose(s)), later = evoChoices(s);
    const lines = topRules(state.targets[i].rules).filter((r) => leagues.includes(r.league))
      .map((r) => `<p class="warn">${name} can't reach ${inLeague(SHORT[r.league])}'s ${n(CAPS[r.league]!)} cap: its best is CP ${n(shortOfCap(s, r) ?? 0)} (${levelText(r)}).</p>`).join('');
    const pick = pickButtons(i, later, 'Sort for', '') || `<button type="button" data-evo-pick="${i}">Choose an evolution</button>`;
    return `<div class="evo-ask">${lines}<p>If you're sorting for an evolution${later.some((x) => x.mega) ? ' or its Mega' : ''}, pick it so its stats are used.</p>
      <div class="row">${pick}${sortAllButton(i, later, '')}<button type="button" class="ghost" data-evo-ok="${i}">Use ${name} anyway</button></div></div>`;
  }).join('');
}
