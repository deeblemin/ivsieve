/* How a setup for all species is put into words: what the general rules keep, and what an exception asks for. Depends only on what it
   is given. */
import { displayName, storageForm, type SpeciesRow } from '../../data';
import type { KeepStars } from '../../engine/appraisal';
import { cardSummary, lineNames, listNames, prose } from '../cardText';
import { n } from '../num';
import { byId } from '../plan';
import { inLeague, LEAGUES, SHORT, type AllPart, type League, type RaidList, type Target } from '../state';
import { noPvp, numbersOf, type General } from './wants';
export { noPvp };

export const leagueName = (l: League) => inLeague(SHORT[l]);
/** "Great and Ultra League" */
export const leaguesText = (ls: readonly League[]) => (ls.includes('little') ? listNames(ls.map(leagueName)) : `${listNames(ls.map((l) => SHORT[l]))} League`);

/** What the general rules keep, in two or three sentences. */
export function rulesText(a: AllPart): string {
  // A number that can't be read is asked about beside its field.
  const v = numbersOf(a), capped = a.leagues.filter((l) => l !== 'master'), num = (x: string) => (/^\d+$/.test(x.trim()) ? n(Number(x)) : '…'), one = a.leagues.length === 1;
  if (noPvp(a)) return 'Nothing is kept for PvP, except by your exceptions. What else stays is under What to keep.';
  const at = (ls: readonly League[]) => (one ? '' : ` in ${leaguesText(ls)}`);
  const best = [...(capped.length ? [`the best ${num(v.top)} IVs${at(capped)}`] : []), ...(a.leagues.includes('master') ? [`the best ${num(v.master)}${one ? ' IVs' : at(['master'])}`] : [])];
  const cups = a.cups.length ? `${a.leagues.length ? ' The same goes for' : `Keeps the best ${num(v.top)} IVs of`} the top 50 of ${a.cups.length === 1 ? 'the cup' : `the ${a.cups.length} cups`} you ticked.` : '';
  const top = a.leagues.length ? `For the top ${num(v.species)} species of ${one ? leagueName(a.leagues[0]) : 'each league'}, keeps ${listNames(best)}.${cups}` : cups;
  const near = Number(v.near) ? `, or can reach ${num(v.near)}% of the CP cap` : '';
  const rest = capped.length && Number(v.rest) !== 0 ? ` For the others, the best ${num(v.rest)}${at(capped)}${Number(v.score) ? ` if they score ${v.score.trim()} or more${one ? '' : ' there'}${near}` : ''}.` : '';
  return `${top}${rest} Earlier evolutions keep the best for what they can become.`;
}

const WHY = { top: (g: General) => (g.place ? `, ranked ${n(g.place)}` : ''), score: (g: General) => `, scores ${g.score}`, near: (g: General) => `, can reach ${n(g.cp!)} CP`, cup: (g: General) => `, for ${g.cup}`, unranked: (g: General) => `, in no ranking, but can reach ${n(g.cp!)} CP` };
/** "Great League: best 100, ranked 12" */
export const generalText = (g: General) => `${leagueName(g.league)}: best ${n(g.n)}${WHY[g.why](g)}`;
export const byLeague = (gs: readonly General[]) => [...gs].sort((a, b) => LEAGUES.indexOf(a.league) - LEAGUES.indexOf(b.league));

/** "kept", "kept with 15 Attack" */
export const starsText = (keep: KeepStars | undefined) => (keep === 'attack' ? 'kept with 15 Attack' : keep ? 'kept' : 'not kept');
/** What an exception asks for, on its closed card. */
export function exceptionText(t: Target): string {
  const s = byId.get(t.species);
  const what = t.how === 'leave' ? 'Left alone: never selected' : t.how === 'none' ? 'Keeps none for PvP' : cardSummary(t).split('\n')[0];
  const before = s ? lineNames(storageForm(s)).earlier : [];
  return [what, ...(before.length && !t.family ? ['only this evolution'] : []), ...(t.stars === undefined || t.how === 'leave' ? [] : [`3-star ones ${starsText(t.stars)}`])].join(' · ');
}
/** "Same for its earlier evolutions, Marill and Azurill" */
export function earlierText(s: SpeciesRow): string {
  const names = lineNames(storageForm(s)).earlier.reverse();
  return names.length ? `Same for its earlier ${names.length === 1 ? 'evolution' : 'evolutions'}, ${listNames(names)}` : '';
}

export const RAID_LABELS: [RaidList, string][] = [
  ['none', "Don't keep any for raids"], ['5', 'The top 5 attackers of each type'], ['10', 'The top 10 attackers of each type'], ['15', 'The top 15 attackers of each type'], ['all', 'Every species'],
];
export const nameOf = (id: string) => { const s = byId.get(id); return s ? displayName(s) : id; };
export const shortName = (id: string) => { const s = byId.get(id); return s ? prose(s) : id; };
/** "December 30, 2026" */
export const dateText = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const days = (k: number) => (k === 1 ? '24 hours' : `${n(k)} days`);
