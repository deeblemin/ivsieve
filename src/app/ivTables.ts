// The "Matching IVs" tables: one per spread, with the stats each IV has at that league's best level.
// Loaded on demand (only once someone opens the list), so it stays out of the main script.
import { bestStats } from '../engine/stats';
import type { BestStats, IV } from '../engine/types';
import { SPECIES, inseparableForms, storageForm, type SpeciesRow } from '../data';
import { CAPS, spreadName, type Rule } from './state';
import { ruleKeepers, scoresAt, type TargetPlan } from './plan';

const n = (x: number) => x.toLocaleString('en-US');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Rows shown per table; the rest are counted. */
export const MAX_ROWS = 200;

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
  /** How many of the regular rows are past the top N because they tie the last place. */
  tied: number;
  buddyLevel: number;
}

const ruleText = (r: Rule) => (r.mode === 'top'
  ? `top ${n(Math.max(0, Math.floor(Number(r.topN) || 0)))}${r.rankBy === 'bulk' ? ' by bulk' : ''}${Number(r.topAtkMin) > 0 ? `, Attack ${r.topAtkMin}+` : ''}`
  : 'your stat limits') + `${Number(r.cpMin) > 0 ? `, CP ${r.cpMin}+` : ''}, up to level ${r.maxLevel}`;

/** Each IV with its rank under the rule at level L (1 + how many score higher, so ties share a rank), best first. */
function ranked(s: SpeciesRow, r: Rule, ivs: IV[], L: number): IvRow[] {
  const cap = CAPS[r.league];
  const by = r.mode === 'top' ? r.rankBy : 'product';
  const top = r.mode === 'top';
  const sorted = scoresAt(s, cap, L, by, top ? Number(r.topAtkMin) || 0 : 0, top ? Number(r.cpMin) || 0 : 0);
  const all = scoresAt(s, cap, L, by);
  return ivs.flatMap((iv) => {
    const stats = bestStats(s.base, iv, cap, L);
    if (!stats) return [];
    const mine = by === 'bulk' ? stats.def * stats.hp : stats.product;
    // A stats-mode keeper can fall outside the ranked minimums; rank it among every IV that fits instead.
    const list = top ? sorted : all;
    let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] > mine + 1e-9) lo = mid + 1; else hi = mid; }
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
      name: spreadName(rules, ri).replace(/^\w+/, '$& League'),
      rule: ruleText(r),
      rows: ranked(s, r, regular, r.maxLevel),
      buddy: ranked(s, r, extra, r.maxLevel + 1),
      tied: r.mode === 'top' && regular.length > topN ? regular.length - topN : 0,
      buddyLevel: r.maxLevel + 1,
    };
  });
}

const row = ({ iv, rank, stats: b }: IvRow) =>
  `<tr><td>${n(rank)}</td><td>${iv.join('/')}</td><td>${b.cp}</td><td>${b.level}</td><td>${b.atk.toFixed(1)}</td><td>${b.def.toFixed(1)}</td><td>${b.hp}</td></tr>`;

function tableHtml(t: SpreadTable): string {
  const count = t.rows.length + t.buddy.length;
  const more = [t.tied ? `${n(t.tied)} more tied for last place` : '', t.buddy.length ? `${n(t.buddy.length)} more as a best buddy` : ''].filter(Boolean).join(', ');
  const head = `<h4 class="ivt-h">${esc(t.name)} · ${n(count)} IVs</h4><p class="meta">${esc(t.rule)}${more ? ` (${more})` : ''}</p>`;
  if (!count) return `${head}<p class="hint">None.</p>`;
  let left = MAX_ROWS;
  const take = (rows: IvRow[]) => { const out = rows.slice(0, Math.max(0, left)); left -= out.length; return out.map(row).join(''); };
  const body = take(t.rows) + (t.buddy.length && left > 0 ? `<tr class="ivt-bb"><th colspan="7">Also kept as a best buddy (level ${t.buddyLevel})</th></tr>${take(t.buddy)}` : '');
  return `${head}<div class="scroll ivt" tabindex="0" role="region" aria-label="${esc(t.name)} IVs"><table><thead><tr><th></th><th></th><th colspan="5">Stats at this CP</th></tr><tr><th>#</th><th>IVs</th><th>CP</th><th>Lvl</th><th>Atk</th><th>Def</th><th>HP</th></tr></thead><tbody>${body}</tbody></table></div>${count > MAX_ROWS ? `<p class="hint">Showing the best ${MAX_ROWS} of ${n(count)}.</p>` : ''}`;
}

/** "Hundo: 15/15/15 · Functional hundos (3): 15/15/14, …": keeps that don't depend on a league. */
function alsoKept(tp: TargetPlan): string {
  const parts = ['Hundo', 'Functional hundo', 'Nundo'].map((tag) => [tag, [...tp.why].filter(([, tags]) => tags.includes(tag)).map(([k]) => k)] as const).filter(([, ivs]) => ivs.length).map(([tag, ivs]) => `${ivs.length > 1 ? `${tag}s (${ivs.length})` : tag}: ${ivs.slice(0, 6).join(', ')}${ivs.length > 6 ? `, +${ivs.length - 6} more` : ''}`);
  return parts.length ? `<p class="meta">Also kept: ${esc(parts.join(' · '))}</p>` : '';
}

/** The whole "Matching IVs" list for one picked species. */
export function ivTablesHtml(tp: TargetPlan, rules: Rule[]): string {
  if (!tp.keepers.length) return '<p class="hint">None.</p>';
  const others = inseparableForms(storageForm(tp.species));
  const own = (SPECIES.find((x) => x.id === tp.species.id) ?? tp.species).name;
  const forms = [{ s: tp.species, name: own }, ...others.map((o) => ({ s: o, name: o.name }))];
  return forms.map(({ s, name }) => `${others.length ? `<h4 class="ivt-form">${esc(name)}</h4>` : ''}${spreadTables(s, rules).map(tableHtml).join('')}`).join('')
    + alsoKept(tp)
    + '<p class="hint"># is the rank under that spread\'s ranking (tied IVs share a rank). Stats are at the highest level under the CP cap.</p>';
}
