/* What the page says beside the strings. Everything here depends only on what it is given, never on the rest of the page. */
import { esc } from './dom';
import { n } from './num';
import type { OptimizeInput } from './optimize';
import type { Reason } from './plan';
import type { Outcome } from './strategy';

const ordinal = (k: number) => n(k) + (k % 100 >= 11 && k % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] ?? 'th');
/** Where the keeper count comes from, so a total bigger than "top 100" doesn't look like a mistake. */
export function breakdownHtml(total: number, parts: Reason[]): string {
  if (!parts.length) return '';
  const bb = parts.some((p) => p.reason.includes('best buddy'));
  const forms = parts.some((p) => /\)$/.test(p.reason) && !p.reason.includes('best buddy'));
  // A top list that ran long because of ties is shown as its number plus the ties, so "top 100" never reads as 101.
  let ties = false;
  const rows = parts.flatMap(({ reason, count, top }, i) => {
    const row = (k: number) => `<li><b>${n(k)}</b> ${i ? 'more ' : ''}for ${esc(reason)}</li>`;
    if (top === undefined || count <= top) return [row(count)];
    ties = true;
    return [row(top), `<li><b>${n(count - top)}</b> more tied for ${ordinal(top)} place${/ with Atk /.test(reason) ? ' or, once rounded, reaching the Min Attack' : ''}</li>`];
  });
  const notes = [
    bb ? 'A best buddy is one level higher, so other IVs fit under the cap and rank best. Those are kept too.' : '',
    ties ? 'Tied IVs have exactly the same stats at their best level, so all are kept.' : '',
    forms ? 'Forms a search can\'t tell apart add theirs.' : '',
    'Each IV is counted once, under the first reason it is kept.',
  ].filter(Boolean);
  return `<details class="why-count"><summary>What makes up the ${n(total)} keeper IVs?</summary>
    <ul class="tight">${rows.join('')}</ul>
    <p class="meta">${notes.map(esc).join(' ')}</p></details>`;
}

/** How each species does, when there are several: one average hides the one that sorts badly. */
export function eachHtml(each: Record<string, number | null> | undefined, total: number): string {
  const xs = Object.entries(each ?? {}).sort(([, a], [, b]) => (b ?? -1) - (a ?? -1));
  if (xs.length < 2) return '';
  const pct = (v: number | null) => (v === null ? 'all protected' : `${(v * 100).toFixed(0)}%`);
  const [top] = xs, low = xs.filter(([, v]) => v !== null).pop();
  return `<details class="each"><summary>Left to check, by species: ${esc(top[0])} ${pct(top[1])}${low && low !== top ? ` to ${esc(low[0])} ${pct(low[1])}` : ''}</summary>
    <ul class="tight">${xs.map(([l, v]) => `<li>${esc(l)}: ${pct(v)}</li>`).join('')}</ul><p class="hint">To lower one, keep fewer IVs on its card: a smaller number, or one league less.${xs.every(([, v]) => v === null || v > total) ? ' The total above is lower because earlier evolutions they share count once there, but for each of them here.' : ''}</p></details>`;
}

/** The hint that a 20,000-character limit would leave noticeably fewer to check, when it would: at least 2 in 100, enough to be worth a paste test. */
export function upsellHtml(compare: Outcome | null, left: number, pieces: number): string {
  const cmpLeft = compare && compare.result.pieces.length <= pieces ? compare.check.leftoverShare * 100 : null;
  return cmpLeft !== null && left - cmpLeft >= 2 ? `<p class="hint">With a 20,000-character limit, about ${cmpLeft.toFixed(1)}% would be left instead. Only switch if the paste test passes on your device at 20,000 characters: choose 20,000 under This device, then run it.</p>` : '';
}

/** Runs of consecutive whole levels, e.g. [1,2,3,7] -> "1 to 3 and 7". */
export function levelRuns(ls: number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < ls.length; ) {
    let j = i; while (j + 1 < ls.length && ls[j + 1] === ls[j] + 1) j++;
    runs.push(i === j ? `${ls[i]}` : `${ls[i]} to ${ls[j]}`); i = j + 1;
  }
  return runs.length > 1 ? `${runs.slice(0, -1).join(', ')} and ${runs[runs.length - 1]}` : runs[0];
}

/**
 * Why the strings select none of a species: costumes are protected and every one counts as one (Armored Mewtwo), with where to
 * change it; otherwise a general pointer.
 */
export function blindText(label: string, input: OptimizeInput): string {
  const none = `These strings can't select any ${label}`;
  return input.guards.includes('!costume') && input.entries.some((x) => x.label === label && x.formTerms?.includes('costume'))
    ? `${none}: every one counts as a costume in the game, and you protect Costume Pokémon. To sort them, turn off Costume under What to keep (for every species).`
    : `${none}, so every one stays. Check What to keep, and your own search terms there.`;
}

export function ending(text: string): string {
  const cut = text.lastIndexOf('&', text.length - 12);
  return '…' + text.slice(cut >= 0 && text.length - cut <= 28 ? cut : Math.max(0, text.length - 20));
}
