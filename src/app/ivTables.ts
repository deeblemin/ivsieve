// The "Keeper IVs" tables: one per spread, with the stats each IV has at that league's best level.
// Loaded on demand (only once someone opens the list), so it stays out of the main script.
import { bestStats } from '../engine/stats';
import type { BestStats, IV } from '../engine/types';
import { SPECIES, pickedForms, sameStats, sameStatsName, storageForm, type SpeciesRow } from '../data';
import { list as listNames } from './linkSafety';
import { n } from './num';
import { CAPS, inLeague, minCp, SHORT, spreadName, type Rule } from './state';
import { ruleKeepers, scoresAt, type TargetPlan } from './plan';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Rows shown per table; the rest are counted. */
export const MAX_ROWS = 500;

export interface IvRow { iv: IV; rank: number; stats: BestStats }
export interface SpreadTable {
  /** "Great League", or "Great League #2" when there are two Great League spreads. */
  name: string;
  /** The spread's rule in words: "top 100, up to level 50". */
  rule: string;
  /** Kept at the regular level limit, best first. */
  rows: IvRow[];
  /** Kept only as a best buddy (one level higher), best first. */
  buddy: IvRow[];
  /** How many of the regular rows are past the top N: they tie the last place or, with a minimum Attack (edge), reach that only
   * once rounded. */
  tied: number;
  edge: boolean;
  buddyLevel: number;
}

const conditions = (r: Rule) => `${r.mode === 'top' && Number(r.topAtkMin) > 0 ? `, Attack ${r.topAtkMin}+` : ''}${minCp(r) ? `, CP ${r.cpMin}+` : ''}`;
const ruleText = (r: Rule) => (r.mode === 'top'
  ? `top ${n(Math.max(0, Math.floor(Number(r.topN) || 0)))}${r.rankBy === 'bulk' ? ' by bulk' : ''}`
  : 'your stat limits') + `${conditions(r)}, up to level ${r.maxLevel}`;

/** Each IV with its rank under the rule at level L (1 + how many score higher, so ties share a rank), best first. */
function ranked(s: SpeciesRow, r: Rule, ivs: IV[], L: number): IvRow[] {
  const cap = CAPS[r.league];
  const by = r.mode === 'top' ? r.rankBy : 'product';
  const top = r.mode === 'top';
  const sorted = scoresAt(s, cap, L, by, top ? Number(r.topAtkMin) || 0 : 0, top ? minCp(r) : 0);
  const all = scoresAt(s, cap, L, by);
  return ivs.flatMap((iv) => {
    const stats = bestStats(s.base, iv, cap, L);
    if (!stats) return [];
    const mine = by === 'bulk' ? stats.def * stats.hp : stats.product;
    // A stats-mode keeper can fall outside the ranked minimums; rank it among every IV that fits instead.
    const list = top ? sorted : all;
    let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] > mine + 1e-6) lo = mid + 1; else hi = mid; }
    return [{ iv, rank: lo + 1, stats }];
  }).sort((a, z) => a.rank - z.rank);
}

/** The tables for one species form: exactly the IVs each spread keeps, split into regular and best-buddy-only. */
export function spreadTables(s: SpeciesRow, rules: Rule[]): SpreadTable[] {
  return rules.map((r, ri) => {
    const regular = ruleKeepers(s, { ...r, bestBuddy: false });
    const seen = new Set(regular.map((iv) => iv.join('/')));
    const extra = r.bestBuddy ? ruleKeepers(s, r).filter((iv) => !seen.has(iv.join('/'))) : [];
    const topN = Math.floor(Number(r.topN) || 0);
    return {
      name: spreadName(rules, ri).replace(/^.*$/, inLeague),
      rule: ruleText(r),
      rows: ranked(s, r, regular, r.maxLevel),
      buddy: ranked(s, r, extra, r.maxLevel + 1),
      tied: r.mode === 'top' && regular.length > topN ? regular.length - topN : 0,
      edge: r.mode === 'top' && Number(r.topAtkMin) > 0,
      buddyLevel: r.maxLevel + 1,
    };
  });
}

type Standing = IvRow & { kept: boolean; buddy: boolean };
/** Where one IV stands under a rule: at the regular level limit, and as a best buddy if that keeps it and takes it past that limit,
 * or is the only way it is kept. None if it never fits the league. */
export function standings(s: SpeciesRow, r: Rule, iv: IV): Standing[] {
  const has = (rule: Rule) => ruleKeepers(s, rule).some((x) => x.every((v, i) => v === iv[i]));
  const at = (level: number, kept: boolean, buddy: boolean) => ranked(s, r, [iv], level).map((x) => ({ ...x, kept, buddy }));
  const top = (r.maxLevel + 1) as Rule['maxLevel'], regular = has({ ...r, bestBuddy: false });
  const asBuddy = r.bestBuddy && (regular ? has({ ...r, bestBuddy: false, maxLevel: top }) : has(r)) ? at(top, true, true).filter((x) => !regular || x.stats.level > r.maxLevel) : [];
  return [...at(r.maxLevel, regular, false), ...asBuddy];
}
/** Whether a rule keeps an IV, in words, and which ones it keeps. */
const verdict = (r: Rule, kept: boolean) => {
  const best = `the best ${n(Math.max(0, Math.floor(Number(r.topN) || 0)))}${r.rankBy === 'bulk' ? ' by bulk' : ''}${conditions(r).replace(', ', ' with ')}`;
  const why = r.mode !== 'top' ? `${kept ? 'within' : 'outside'} your stat limits` : kept ? `among ${best}` : `only ${best} are kept`;
  return `<span class="${kept ? 'ok' : 'bad'}-mark">${kept ? '✓ Keeper' : '✗ Not for this league'}</span><span class="meta">: ${why}</span>`;
};
/** More rows than this, and those that aren't keepers fold away: an Eevee has 20. */
const SHOWN = 6;
/** One IV's stats in each league its species is kept for, whether it is a keeper there or not. */
export function standingsHtml(asked: readonly { s: SpeciesRow; name: string; rules: readonly Rule[] }[], iv: IV): string {
  const limit = (r: Rule) => (r.mode === 'top' ? Number(r.topN) || 0 : 0);
  const every = asked.flatMap(({ s, name, rules }) => rules.flatMap((r) => standings(s, r, iv).map((at) => ({ ...at, r, name })))).sort((a, z) => Number(z.kept) - Number(a.kept) || limit(z.r) - limit(a.r));
  // A form asked about twice in a league is there once, by the rule that keeps the most. As a best buddy it has a row of its own.
  const seen = new Set<string>();
  const all = every.filter((x) => { const key = `${x.r.league} ${x.buddy} ${x.name}`; return !seen.has(key) && seen.add(key); });
  // Species with the same stats (Gardevoir and Gallade) share a row.
  const by = new Map<string, (typeof all)[number] & { names: Set<string> }>();
  for (const x of all) {
    const key = JSON.stringify([x.r.league, verdict(x.r, x.kept), x.rank, x.stats, x.buddy]);
    by.set(key, by.get(key) ?? { ...x, names: new Set() }).get(key)!.names.add(x.name);
  }
  // What it is as a best buddy goes right below what it is otherwise. Keepers first, best rank first; then those the fewest places short.
  type Row = (typeof all)[number] & { names: Set<string> };
  const found = [...by.values()], buddies = found.filter((x) => x.buddy);
  const groups = found.filter((x) => !x.buddy).map((x): Row[] => [x, ...buddies.filter((y) => y.r.league === x.r.league && [...y.names].some((name) => x.names.has(name)))]);
  const isKept = (g: Row[]) => g.some((x) => x.kept), short = ([x]: Row[]) => (x.r.mode === 'top' ? Math.max(0, x.rank - limit(x.r)) : 4096);
  groups.sort((a, z) => Number(isKept(z)) - Number(isKept(a)) || (isKept(a) ? 0 : short(a) - short(z)) || a[0].rank - z[0].rank);
  if (!groups.length) return '';
  const fold = groups.flat().length > SHOWN ? Math.max(groups.filter(isKept).length, 3) : groups.length, rest = groups.slice(fold);
  const table = (rows: Row[]) => `<table class="iv-one"><thead><tr><th>Rank</th><th>CP</th><th>Level</th><th>Atk</th><th>Def</th><th>HP</th></tr></thead>${rows.map(({ names, r, rank, buddy, kept, stats: b }) =>
    `<tbody><tr><th colspan="6" scope="rowgroup"><div>${esc(listNames([...names]))}${buddy ? ' as a best buddy' : ''}, ${esc(inLeague(SHORT[r.league]))}</div>${verdict(r, kept)}</th></tr><tr><td>${n(rank)}</td><td>${n(b.cp)}</td><td>${b.level}</td><td>${b.atk.toFixed(1)}</td><td>${b.def.toFixed(1)}</td><td>${b.hp}</td></tr></tbody>`).join('')}</table>`;
  return `<p class="hint">In each league it is sorted for:</p>${table(groups.slice(0, fold).flat())}${rest.length ? `<details><summary>${rest.length} more that it isn't kept for</summary>${table(rest.flat())}</details>` : ''}`;
}

const row = ({ iv, rank, stats: b }: IvRow) =>
  `<tr><td>${n(rank)}</td><td>${iv.join('/')}</td><td>${b.cp}</td><td>${b.level}</td><td>${b.atk.toFixed(1)}</td><td>${b.def.toFixed(1)}</td><td>${b.hp}</td></tr>`;

const countOf = (t: SpreadTable) => t.rows.length + t.buddy.length;
function ruleLine(t: SpreadTable): string {
  const more = [t.tied ? `${n(t.tied)} more tied for last place${t.edge ? ' or reaching the Min Attack only once rounded' : ''}` : '', t.buddy.length ? `${n(t.buddy.length)} more as a best buddy` : ''].filter(Boolean).join(', ');
  return `${t.rule}${more ? ` (${more})` : ''}`;
}

/** The full table for one spread, as shown in its panel. */
export function tableHtml(t: SpreadTable): string {
  const count = countOf(t);
  if (!count) return '<p class="hint">None.</p>';
  let left = MAX_ROWS;
  const take = (rows: IvRow[]) => { const out = rows.slice(0, Math.max(0, left)); left -= out.length; return out.map(row).join(''); };
  const body = take(t.rows) + (t.buddy.length && left > 0 ? `<tr class="ivt-bb"><th colspan="7">Also kept as a best buddy (up to level ${t.buddyLevel})</th></tr>${take(t.buddy)}` : '');
  return `<table class="ivt"><thead><tr><th></th><th></th><th colspan="5">Stats at this CP</th></tr><tr><th>#</th><th>IVs</th><th>CP</th><th>Lvl</th><th>Atk</th><th>Def</th><th>HP</th></tr></thead><tbody>${body}</tbody></table>${count > MAX_ROWS ? `<p class="hint">Showing the best ${n(MAX_ROWS)} of ${n(count)}.</p>` : ''}
    <p class="hint"># is the rank under this league's ranking (tied IVs share a rank). Stats are at the highest level under the CP cap.${t.buddy.length ? ` Best-buddy rows are ranked with levels up to ${t.buddyLevel}, the highest a best buddy can reach.` : ''}</p>`;
}

/** "Hundo: 15/15/15 · Functional hundos (3): 15/15/14, …": keeps that don't depend on a league. */
function alsoKept(tp: TargetPlan): string {
  const parts = ['Hundo', 'Functional hundo', 'Nundo'].map((tag) => [tag, [...tp.why].filter(([, tags]) => tags.includes(tag)).map(([k]) => k)] as const).filter(([, ivs]) => ivs.length).map(([tag, ivs]) => `${ivs.length > 1 ? `${tag}s (${ivs.length})` : tag}: ${ivs.slice(0, 6).join(', ')}${ivs.length > 6 ? `, +${ivs.length - 6} more` : ''}`);
  return parts.length ? `<p class="meta">Also kept: ${esc(parts.join(' · '))}</p>` : '';
}

/** Each form's tables: the picked form first, then the others picked with it. */
function formsOf(tp: TargetPlan, rules: Rule[]) {
  const stored = storageForm(tp.species), others = pickedForms(stored).filter((f) => !sameStats(f, stored));
  const own = SPECIES.find((x) => x.id === tp.species.id) ?? tp.species;
  // Forms with the same stats share one set of tables, named for all of them: "Wormadam (Plant & Sandy)".
  return [{ s: tp.species, name: sameStatsName(own, tp.species) }, ...others.map((o) => ({ s: o, name: sameStatsName(o, tp.species) }))]
    .filter((f, k, all) => all.findIndex((g) => g.name === f.name) === k).map((f) => ({ ...f, tables: spreadTables(f.s, rules), several: others.length > 0 }));
}

/** The "Keeper IVs" list for picked species i: one button per spread, each opening its full table. */
export function ivTablesHtml(tp: TargetPlan, rules: Rule[], i = 0): string {
  if (!tp.keepers.length) return '<p class="hint">None.</p>';
  return formsOf(tp, rules).map(({ name, tables, several }, fi) => `${several ? `<h4 class="ivt-form">${esc(name)}</h4>` : ''}${tables.map((t, ri) =>
    `<button type="button" class="ivt-open" data-ivt="${i}-${fi}-${ri}"${countOf(t) ? '' : ' disabled'}><b>${esc(t.name)} · ${n(countOf(t))} IVs</b><span class="meta">${esc(ruleLine(t))}</span>${countOf(t) ? '<span class="ivt-go">Show IVs<span aria-hidden="true"> ›</span></span>' : ''}</button>`).join('')}`).join('')
    + alsoKept(tp);
}

/** Open one spread's full table in a full-screen panel; Done, Escape or Back closes it and returns focus. */
export function openIvPanel(tp: TargetPlan, rules: Rule[], fi: number, ri: number, from: HTMLElement | null) {
  const f = formsOf(tp, rules)[fi];
  const t = f?.tables[ri];
  if (!t) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'word-panel iv-panel';
  dlg.setAttribute('aria-labelledby', 'iv-panel-h');
  dlg.innerHTML = `<div class="wp-head"><div><h2 id="iv-panel-h">${esc(f.name)}: ${esc(t.name)}</h2><p class="meta">${n(countOf(t))} IVs · ${esc(ruleLine(t))}</p></div><button type="button" data-ivclose>Done</button></div>
    <div class="ivt-scroll" tabindex="0" role="region" aria-label="${esc(t.name)} IVs">${tableHtml(t)}</div>`;
  const closed = () => { dlg.remove(); document.documentElement.classList.remove('panel-open'); from?.focus(); };
  dlg.addEventListener('close', closed);
  // Browsers without <dialog> (old ones, and test pages) get a plain open attribute.
  dlg.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-ivclose]')) { if (typeof dlg.close === 'function') dlg.close(); else closed(); } });
  document.body.append(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  document.documentElement.classList.add('panel-open'); // the page behind stays put while the panel scrolls
  (dlg.querySelector('[data-ivclose]') as HTMLElement).focus();
}
