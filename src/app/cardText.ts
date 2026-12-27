/* What a species' card says of its species and spreads. Everything here depends only on what it is given, never on the rest of the page. */
import { SPECIES, coveredLine, displayName, earlierDex, formTerms, lineDex, pickedForms, rowForms, variantRegion, type SpeciesRow } from '../data';
import { formPasses } from '../engine/forms';
import { NO_LIMITS } from './cards';
import { esc } from './dom';
import { evolutionStages, shortOfCap, topCp, topLevel } from './evolve';
import { n } from './num';
import { CAPS, LEAGUES, MAX_RULES, SHORT, inLeague, minCp, type League, type Rule, type Target } from './state';

/** "A, B and C". */
export const listNames = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');
/** "A, B or C". */
export const orList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0] ?? '');
/** A species' name in a sentence: "Pikachu" for all its forms the search sorts together, not "Pikachu (all 9 forms)". */
export const prose = (s: SpeciesRow) => (pickedForms(s).length > 1 ? displayName(s).replace(/ \(.*\)$/, '') : displayName(s));
/** An earlier evolution by one name for all its forms ("Burmy" for its cloaks), but with its region: Galarian Slowpoke has evolutions of its own. */
export const stageName = (s: SpeciesRow) => (variantRegion(s) ? prose(s) : prose(s).replace(/ \(.*\)$/, ''));
/** Names of the earlier evolutions a string covers, one per Pokedex number. */
export function lineNames(s: SpeciesRow): { earlier: string[] } {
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

/** Its evolutions stage by stage: "Shelgon, then Salamence"; a choice at one stage with "or" ("Gardevoir or Gallade"). */
export function stagesText(s: SpeciesRow, later: readonly SpeciesRow[]): string {
  return evolutionStages(s, later).map((xs) => orList(xs.map((x) => esc(prose(x))))).join(', then ');
}

/** For a species whose strings cover nothing it evolves from: why. A regional form's data can name an ordinary Pokémon that
 * can't become it in normal play (Koffing for Weezing (Galarian)). */
export function notFrom(s: SpeciesRow): string {
  const from = SPECIES.find((x) => x.dex === s.from);
  if (!from) return `Covers only ${esc(prose(s))}: the game's data lists nothing that evolves into it.`;
  const name = esc(prose(from).replace(/ \(.*\)$/, ''));
  return `${name} can evolve into ${esc(prose(s))} only during some events, if at all, so this card leaves ${name} alone.`;
}

/** "level 51, best buddy" */
export const levelText = (r: Rule) => `level ${topLevel(r)}${r.bestBuddy ? ', best buddy' : ''}`;
/** How high a spread's levels go: "up to level 51 with best buddy", or "up to level 50, no best buddy". */
export const levelReach = (r: Rule) => (r.bestBuddy ? `up to level ${r.maxLevel + 1} with best buddy` : `up to level ${r.maxLevel}, no best buddy`);
/** For each league in the spreads, the spread allowing the highest CP. */
export const topRules = (rules: Rule[]) => [...new Map(rules.map((r) => [r.league, r] as const).sort(([, a], [, b]) => topLevel(a) - topLevel(b))).values()];
/** The least CP and Attack a spread asks for: "min CP 1490". */
export const minimums = (r: Rule) => [...(minCp(r) ? [`min CP ${r.cpMin.trim()}`] : []), ...(r.mode === 'top' && r.topAtkMin.trim() ? [`min Attack ${r.topAtkMin.trim()}`] : [])];
/** What "More options" holds, said while it's closed: "More options: level 50, best buddy, min CP 1,490". */
export function moreLabel(r: Rule): string {
  return `More options: ${[levelReach(r), ...minimums(r)].join(', ')}`;
}

/** A spread in a few words, with every setting that differs from a new spread's: "Ultra: top 50 by bulk, level 40". */
export function spreadSummary(r: Rule): string {
  const parts = [r.mode === 'top' ? `top ${r.topN.trim() || '?'}${r.rankBy === 'bulk' ? ' by bulk' : ''}` : 'stat limits'];
  if (r.maxLevel !== 50 || !r.bestBuddy) parts.push(levelReach(r));
  return `${SHORT[r.league]}: ${[...parts, ...minimums(r)].join(', ')}`;
}

export function cardSummary(t: Target, keepers?: number, left?: number | null): string {
  return [t.rules.map(spreadSummary).join(' · '), [keepers === undefined ? '' : `${n(keepers)} keeper IVs`, left === undefined || left === null ? '' : `${(left * 100).toFixed(0)}% left to check`, t.family ? '' : 'earlier evolutions not covered'].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
}

/**
 * Facts about a card that depend only on its species and spreads, never on what else is listed: said the same
 * however the card came about (typed, added beside its evolution, sorted for all).
 */
export function capFacts(s: SpeciesRow, rules: Rule[]): string {
  const name = esc(prose(s));
  const short = topRules(rules).map((r) => [r, shortOfCap(s, r)] as const).filter(([, top]) => top !== null);
  if (!short.length) return '';
  // One sentence per best CP: "under the Great and Ultra League caps" rather than the same sentence twice.
  const byTop = new Map<string, League[]>();
  for (const [r, top] of short) { const k = `${n(top!)} (${levelText(r)})`; byTop.set(k, [...new Set([...(byTop.get(k) ?? []), r.league])]); }
  return `<p>${[...byTop].map(([top, ls]) => `${name}'s best is CP ${top}, under ${ls.length === 1 ? `${inLeague(SHORT[ls[0]])}'s ${n(CAPS[ls[0]]!)} cap` : `the ${listNames(ls.map((l) => inLeague(SHORT[l])))} caps`}, so its IVs are ranked at its highest level.`).join(' ')}</p>`;
}

/** Close enough to a league's cap to be used there as it is: Chansey is, at 1,435. Little Cup is for Pokémon that haven't evolved. */
export const usableAsIs = (x: SpeciesRow, rules: Rule[]) => rules.some((r) => CAPS[r.league] !== null && topCp(x, r) >= CAPS[r.league]! * 0.8);
/** The spreads to copy onto an added species, without this one's stat limits: those whose cap it can reach (Little Cup always), or all if none. */
export function spreadsFor(x: SpeciesRow, rules: Rule[]): { rules: Rule[]; off: string } {
  const fit = rules.filter((r) => r.league === 'little' || shortOfCap(x, r) === null);
  const keep = fit.length ? fit : rules;
  const off = [...new Set(rules.filter((r) => !keep.includes(r)).map((r) => inLeague(SHORT[r.league])))];
  return { rules: keep.map((r) => ({ ...r, ...NO_LIMITS })), off: off.length ? ` ${listNames(off)} left off for ${displayName(x)}: it can't reach the cap.` : '' };
}

/** The card whose only league was tapped: it can't go off, and the line under the leagues says so until another is on. About as long as what
 * it replaces, so that nothing below moves. */
let onlyTapped: Target | null = null;
export function setOnlyTapped(t: Target | null) { onlyTapped = t; }
export const onlyText = (l: League) => `${inLeague(SHORT[l])} is the only one on, so it stays on until you tap another.`;

/** Which leagues a card keeps the best for: what decides most about what the strings take, so it comes first. */
export function leaguesHtml(t: Target, i: number): string {
  const full = t.rules.length >= MAX_RULES, on = new Set(t.rules.map((r) => r.league));
  return `<div class="leagues" role="group" aria-label="Leagues to keep the best for"><p>Keep the best for</p><div class="row">${LEAGUES.map((l) =>
    `<button type="button" class="small" data-addrule="${i}" data-league="${l}" aria-pressed="${on.has(l)}"${on.has(l) ? (on.size < 2 ? ' aria-disabled="true"' : '') : full ? ' disabled' : ''}>${inLeague(SHORT[l])}</button>`).join('')}</div>
    ${full ? `<p class="hint">${MAX_RULES} league rules is the most one species holds.</p>` : `<p class="hint">${onlyTapped === t && on.size < 2 ? `<b>${onlyText(t.rules[0].league)}</b>` : 'Tap every league you play: the best for any other one can be transferred.'}</p>`}</div>`;
}
