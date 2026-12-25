/* On each card: the list of keeper IVs, and the check of one Pokémon's IVs against the strings on screen. */
import { dexInfo, displayName, pickedForms, rowForms, storageForm, type SpeciesRow } from '../data';
import { ALL_LEVELS } from '../engine/cpm';
import { selectedLevels } from '../engine/levels';
import { byStatsAlone } from '../engine/simulate';
import type { IV } from '../engine/types';
import { listNames, orList } from './cardText';
import { esc } from './dom';
import { n } from './num';
import { ivReport, keptForOthers, plan, settingProblems } from './plan';
import { levelRuns } from './resultText';
import { state } from './session';
import { reloadIfStale } from './stale';
import { FRESH_LEVELS } from './state';
import { modelPieces, shownUserTerms, upToDate } from './strings';

/** The "Keeper IVs" tables, from a module loaded the first time the list is opened. */
export function keeperTable(i: number, list: Element) {
  const tp = plan(state, i).targets[i];
  if (tp) void import('./ivTables').then(({ ivTablesHtml }) => { list.innerHTML = ivTablesHtml(tp, state.targets[i].rules, i); }, () => { reloadIfStale('page'); });
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ivt]');
  if (!b) return;
  const [i, fi, ri] = b.dataset.ivt!.split('-').map(Number);
  const tp = plan(state, i).targets[i];
  if (tp) void import('./ivTables').then(({ openIvPanel }) => openIvPanel(tp, state.targets[i].rules, fi, ri, b), () => { reloadIfStale('page'); });
});

export const ivChecks: (() => void)[] = [];
export function ivCheck(i: number) {
  const out = document.querySelector(`[data-ivout="${i}"]`);
  if (!out) return;
  const vals = [0, 1, 2].map((j) => (document.querySelector(`[data-iv="${i}-${j}"]`) as HTMLInputElement | null)?.value.trim() ?? '');
  if (vals.some((v) => v === '')) { out.textContent = 'Enter three IVs from 0 to 15.'; return; }
  const iv = vals.map(Number) as unknown as IV;
  if (iv.some((v) => !Number.isInteger(v) || v < 0 || v > 15)) { out.textContent = 'Each IV must be a whole number from 0 to 15.'; return; }
  const t = state.targets[i];
  if (settingProblems({ ...state, targets: [t] }).length) { out.textContent = 'First fix the marked field in this card.'; return; }
  const tp = plan(state, i).targets[i];
  if (!tp) { out.textContent = 'Choose a species first.'; return; }
  const key = iv.join('/');
  const among = (r: { amongAtk?: number; amongCp?: number }) => [r.amongAtk ? `Attack ${r.amongAtk}+` : '', r.amongCp ? `CP ${n(r.amongCp)}+` : ''].filter(Boolean).join(' and ');
  // forms picked together with different stats: a report for each ("Giratina (Origin) Great: rank 12 of 4,096, …")
  const forms = pickedForms(storageForm(tp.species));
  const distinct = [...new Map(forms.map((f) => [`${f.base.atk},${f.base.def},${f.base.hp}`, f])).values()];
  const reportFor = (f: SpeciesRow) => ivReport(f.mega || distinct.length < 2 ? tp.species : f, t.rules, iv).map((r) => ({ ...r, league: distinct.length > 1 ? `${displayName(f)} ${r.league}` : r.league }));
  const ranks = (distinct.length > 1 ? distinct.flatMap(reportFor) : reportFor(tp.species)).map((r) => r.shortAtk ? `${r.league}: Attack ${r.shortAtk.atk.toFixed(2)} at level ${r.level}, under the ${r.shortAtk.min} minimum`
    : r.shortCp ? `${r.league}: CP ${n(r.shortCp.cp)} at level ${r.level}, under the ${n(r.shortCp.min)} minimum`
    : r.rank ? `${r.league}: ${r.by === 'bulk' ? 'bulk rank' : 'rank'} ${n(r.rank)} of ${n(r.of)}${among(r) ? ` with ${among(r)}` : ''}${r.plain ? ` (rank ${n(r.plain)} by stat product)` : ''}, CP ${n(r.cp)} at level ${r.level}${r.buddy ? `; as a best buddy, ${r.by === 'bulk' ? 'bulk rank' : 'rank'} ${n(r.buddy.rank)} at level ${r.buddy.level}` : ''}` : `${r.league}: can't fit under the cap`);
  // Forms a type tells apart are judged, and sorted, each by its own stats.
  const verdicts = tp.kinds.map((k) => {
    const mine = k.why.get(key), who = tp.kinds.length > 1 ? `${listNames([...new Set(k.forms.map(displayName))])}: ` : '';
    return `<b class="${mine ? 'ok' : ''}">${esc(`${who}${mine ? `Keeper (${mine.join(', ')}). ${keptText(k.forms, iv, k.caps.get(key) ?? Infinity)}` : `Not a keeper under these rules. ${transferText(k.forms, iv)}`}`.trim())}</b>`;
  });
  const own = displayName(storageForm(tp.species));
  const others = keptForOthers(state, i, iv).map(({ names, what }) => (names.includes(own) ? `It is kept for another card: ${what}.` : `As ${orList(names)}, it is kept for another card: ${what}.`));
  out.innerHTML = [...verdicts, ...others.map(esc), ...ranks.map(esc)].join('<br>');
}

/** Whole levels up to 40: beyond, power-ups take Candy XL, and the strings leave those alone by default. */
const CHECK_LEVELS = Array.from({ length: 40 }, (_, k) => k + 1);
/** Levels, out of these, at which the strings shown now select a Pokémon with these IVs, as any of these forms. */
const levelsHit = (forms: readonly SpeciesRow[], iv: IV, levels: readonly number[]) => [...new Set(forms.flatMap((st) => selectedLevels(modelPieces, st.dex, dexInfo(st.dex), iv, st.base, rowForms(st)[0], levels)))].sort((a, b) => a - b);
/** How far the strings protect a keeper: at any level, or only while it is under its league's cap. */
function keptText(forms: readonly SpeciesRow[], iv: IV, cap: number): string {
  const fresh = state.catchDays && state.fresh, never = `The strings never select it${fresh ? ' at a level it can be caught at' : ''}`;
  if (cap >= 51 || !upToDate() || !levelsHit(forms, iv, (fresh ? FRESH_LEVELS : ALL_LEVELS).filter((L) => L > cap)).length) return `${never}.`;
  return `${never}${fresh ? ',' : ''} up to level ${cap}. Above that it is over the league's CP cap, so it can't be used there, and they may select it.`;
}

/** Whether the strings shown now would transfer a non-keeper with these IVs, at whole levels up to 40. */
function transferText(forms: readonly SpeciesRow[], iv: IV): string {
  if (!upToDate() || !modelPieces.length) return '';
  const hit = levelsHit(forms, iv, CHECK_LEVELS), but = shownUserTerms.some((t) => !byStatsAlone(t)) ? ' (what you added yourself aside)' : '';
  if (hit.length === CHECK_LEVELS.length) return `The strings select it for transfer${but}.`;
  if (!hit.length) return 'The strings don\'t select it, so it stays for you to check by hand.';
  const miss = CHECK_LEVELS.filter((L) => !hit.includes(L));
  const at = (xs: number[]) => `level${xs.length > 1 ? 's' : ''} ${levelRuns(xs)}`;
  return `The strings select it for transfer at ${at(hit)}${but}. At ${at(miss)} it stays for you to check by hand.`;
}
