/* Building the strings, in background workers when the browser can run them. */
import { ALL_ROWS } from '../data';
import { bar } from './bottomBar';
import { onlyAsks, onlyHtml, underCapAsks, underCapHtml } from './cardNotes';
import { cardSummary, listNames, prose } from './cardText';
import { showCard } from './cardView';
import { canTrust, isTrusted } from './device';
import { $, esc, markField } from './dom';
import { boundProblem, BOUNDS, daysProblem, extraProblem } from './fields';
import { badWords, langNow } from './gameLang';
import { langName, VERIFIED, wordsFor } from './i18n';
import { ivCheck, keeperTable } from './ivCheck';
import { forAll } from './kind';
import { changedHtml } from './langView';
import { lowerFirst } from './linkSafety';
import { n } from './num';
import type { OptimizeInput } from './optimize';
import { daysBad, extraBad, maxBad } from './options';
import { refreshWords } from './panels';
import { keeperTotals, plan, rangeHint, settingProblems } from './plan';
import { Pool, solve } from './pool';
import { builderFailed, drawResult, noStrings, show, watchSlow } from './results';
import { state } from './session';
import { reloadIfStale } from './stale';
import { ageTerm, ANDROID_SAFE, clampLen, FRESH_LEVELS, guardsFor, ownTerms } from './state';
import { stayPut } from './stay';
import { compares, inputKey, jobId, newJob, setJobKey, setLastInput, setShownKey, shown } from './strings';
import { gateWords, isFix, langStanding, wordNames } from './wordsNeeded';
import type { Job } from './worker';

// A few background workers build the strategies side by side (one fewer than the device's cores, up to 4).
// Each starts with the species table from the page (see app/workerEntry.ts), so a visit downloads it once.
const makeWorker = () => { const w = new Worker(new URL('./workerEntry.ts', import.meta.url), { type: 'module' }); w.postMessage({ species: ALL_ROWS }); return w; };
export let pool: Pool | null = null;
try { pool = new Pool(makeWorker, Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))); } catch { pool = null; }
// Which engine computed the strings: 'worker' (background threads) or 'inline' (fallback). Read by browser tests.
export const markEngine = () => { document.documentElement.dataset.engine = pool ? 'worker' : 'inline'; };
let current: Job | null = null;
function dispatch(job: Job) {
  current = job;
  watchSlow(job.id);
  // Without background workers, the builder is downloaded only now, and runs on the page.
  if (!pool) { void import('./worker').then(({ run }) => { markEngine(); const r = run(job); if (r.compare !== undefined) compares.set(r.id, r.compare); show(r); }, () => { if (!reloadIfStale('page')) builderFailed(job); }); return; }
  solve(pool, job, (r) => { markEngine(); show(r); }, (r) => {
    if (r.id !== jobId) return;
    compares.set(r.id, r.compare ?? null);
    if (shown?.id === r.id) show(shown); // with the comparison
  }, () => { if (job.id === jobId) watchSlow(job.id); });
}

// If the browser can't run the background workers (or one crashes), compute on the page instead.
if (pool) pool.onBroken = () => { pool = null; if (state.all) forAll?.rebuild(); else if (current?.id === jobId) dispatch(current); };
export function compute() {
  setShownKey(''); // the strings on screen are for the previous settings until the new ones arrive
  setJobKey(inputKey());
  $('#result').classList.remove('stale');
  refreshWords(); // which words need checking depends on the species (genders and sizes)
  const all = state.all ? forAll : null;
  if (state.all && !all) return;
  const { entries, targets, warnings } = all ? { entries: [], targets: [], warnings: [] } : plan(state);
  const bad = new Set(settingProblems(state).map((p) => p.ti));
  targets.forEach((tp, i) => {
    const t = state.targets[i];
    if (!tp) return;
    t.rules.forEach((r, ri) => { const h = document.querySelector(`[data-range="${i}-${ri}"]`); if (h) h.textContent = rangeHint(tp.species, r); });
    const sum = document.querySelector(`[data-ksum="${i}"]`);
    if (sum) sum.textContent = `Keeper IVs: ${bad.has(i) ? '—' : `${n(tp.keepers.length)} of 4,096`}`; // not counted from a value the field rejects
    const csum = document.querySelector(`[data-csum="${i}"]`);
    if (csum) csum.textContent = cardSummary(t, tp.keepers.length);
    const list = document.querySelector(`[data-klist="${i}"]`);
    if (list && (list.closest('details') as HTMLDetailsElement).open) keeperTable(i, list);
    ivCheck(i);
  });
  const out = $('#result');
  if (!all && !entries.length) return noStrings('<p class="hint">Choose a species to get started.</p>', '');
  const problems = settingProblems(state);
  stayPut(() => {
    for (const el of document.querySelectorAll<HTMLInputElement>('input[data-k][aria-invalid="true"]')) markField(el, null);
    for (const p of problems) {
      const el = document.querySelector<HTMLInputElement>(`input[data-t="${p.ti}"][data-r="${p.ri}"][data-k="${p.key}"]`);
      if (!el) continue;
      markField(el, p.message);
      if (el.closest('[data-part]')?.hasAttribute('hidden')) showCard(p.ti, true); // never leave a field that needs fixing out of sight
      const more = el.closest<HTMLDetailsElement>('details.more'); // never leave a field that needs fixing out of sight
      if (more && !more.open) more.open = true;
    }
  });
  const where = [...problems.map((p) => `${p.where}: ${p.message}`), ...(all?.numberProblems() ?? []), ...(daysBad ? [`Which catches are you sorting?, ${BOUNDS.catchDays.label}: ${daysProblem($<HTMLInputElement>('#o-days').value)}`] : []), ...(maxBad ? [`This device, ${BOUNDS.maxLen.label}: ${boundProblem($<HTMLInputElement>('#o-max').value, BOUNDS.maxLen)}`] : []), ...(extraBad ? [`What to keep, other search terms to exclude: ${extraProblem($<HTMLInputElement>('#o-extra').value)}`] : []), ...[...badWords].map(([w, problem]) => `Game language, the word for ${w}: ${lowerFirst(problem)}`)];
  if (where.length) {
    return noStrings(`<p class="warn">Strings appear once ${where.length > 1 ? 'these fields can' : 'this field can'} be read:</p>
      <ul class="tight">${where.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`, `No strings yet: ${where.length === 1 ? 'a field needs' : `${where.length} fields need`} fixing.`);
  }
  const asks = all ? [] : underCapAsks();
  if (asks.length) return noStrings(underCapHtml(asks), `No strings yet: ${asks.length === 1 ? 'a question' : `${asks.length} questions`} about ${listNames(asks.map((a) => prose(a.s)))}.`);
  const wait = all?.waiting();
  if (wait) return noStrings(wait.html, wait.short);
  const only = onlyAsks();
  if (only.length) return noStrings(onlyHtml(only), 'No strings yet: a question about your extra search terms.');
  const lang = langNow();
  const lst = lang === 'english' && !gateWords().length ? null : langStanding();
  if (lst && !lst.ready) {
    return noStrings(`${changedHtml(lang)}
      ${lst.open.length ? `<p class="warn">To show strings in ${esc(langName(lang))}, check ${lst.open.length === 1 ? 'a word' : `${lst.open.length} words`} in your game (a few minutes, once).</p>` : ''}
      ${lst.wrong.length ? `<p class="warn">Marked as not working: ${esc(wordNames(lang, lst.wrong))}. Strings wait until ${lst.wrong.length === 1 ? 'it is' : 'they are'} fixed.</p>` : ''}
      <p class="hint">Under This device, in <b>Game language</b>.${lang === 'english' ? '' : ' Or set your game to English, and choose English here.'}</p>
      ${canTrust(lang) && !isTrusted(lang) && lst.open.some((w) => !isFix(lang, w)) ? `<p class="hint">${esc(langName(lang))}'s default words were checked word by word on a device by others (${esc(VERIFIED[lang])}).</p><button type="button" class="ghost" data-trust="on">Use without checking</button>` : ''}
      <button type="button" class="ghost" id="go-lang">Go to the word check</button>`, 'No strings yet: check the words for your game language.');
  }
  const input: OptimizeInput = {
    entries, guards: guardsFor(state), own: ownTerms(state), extraTerms: state.catchDays ? [ageTerm(state.catchDays)!] : [], maxLen: clampLen(state.maxLen),
    keeperLevels: state.catchDays && state.fresh ? FRESH_LEVELS : undefined, prefer: state.prefer,
    words: wordsFor(lang, state.words),
  };
  setLastInput({ input, ...keeperTotals(targets), warnings });
  out.classList.add('busy');
  const status = $('#status');
  if (status) status.textContent = 'Finding the best strings…'; // in a line kept free for it
  else { drawResult('<p class="meta" id="status" role="status">Finding the best strings…</p>'); bar('Finding the best strings…'); }
  compares.clear();
  if (all) return all.build(input);
  dispatch({ id: newJob(), input, compareLen: input.maxLen <= ANDROID_SAFE ? 20000 : undefined });
}
