/* The strings section: showing what was built, or why there is nothing to show. */
import { displayName } from '../data';
import { coreOf } from '../engine/piece';
import { byStatsAlone } from '../engine/simulate';
import { beforeHtml, branchHtml, capitalsHtml, changedCopyHtml, clashHtml, couldLose, coverHtml, everyTagRisk, risksHtml, tagNamesHtml, TAG_SEARCH_NOTE, tagSearchHtml, tagsToAsk, twoMegasHtml } from './beforeCopying';
import { bar } from './bottomBar';
import { cardSummary, listNames } from './cardText';
import { copiedLately } from './copies';
import { restoreLabel, tempLabel } from './copyText';
import { isTrusted, readWords } from './device';
import { $, announce, asIs, esc, focusQuietly } from './dom';
import { langNow, meaningOf } from './gameLang';
import { langName, translatePiece, translateWith, VERIFIED } from './i18n';
import { ivCheck } from './ivCheck';
import { n } from './num';
import { daysText, freshAsk } from './options';
import { paint } from './paint';
import { plan } from './plan';
import { failureReportUrl } from './reports';
import { blindText, breakdownHtml, eachHtml, ending, upsellHtml } from './resultText';
import { askFresh, firstVisit, state } from './session';
import { marksKept } from './starts';
import { ANDROID_SAFE, shadowsOf } from './state';
import {
  askAtCopy, compares, jobId, jobKey, lastInput, refusedFor, setAskAtCopy, setExtraCopies, setLastInput, setModelPieces, setRefusedFor, setShown, setShownEach,
  setShownKey, setShownNames, setShownPieces, setShownUserTerms, shown, shownEach, tagAsk,
} from './strings';
import { standing, usedWords, WORD_INFO } from './wordCheck';
import { englishFixes, fixesIn, gateWords, isFix, langStanding, plainEnglish, wordNames } from './wordsNeeded';
import type { Job, JobResult } from './worker';

export function show(res: JobResult) {
  if (res.id !== jobId || !lastInput) return; // a newer request is on its way
  setShown(res);
  const out = $('#result');
  out.classList.remove('busy');
  const { input, total, warnings, breakdown } = lastInput;
  const o = res.outcome;
  if (!o || !o.check.ok) {
    const detail = o ? o.check.failures.slice(0, 5) : [res.error ?? 'no result'];
    if (o) console.error(o.check.failures); else console.error(res.error);
    return noStrings(`<p class="warn">IV Sieve couldn't build strings for these settings that pass its safety check, so none are shown. This is a bug in IV Sieve, not something you did.</p>
      <p>To let us know so it can be fixed: <a href="${esc(failureReportUrl('Safety check failed', detail))}" target="_blank" rel="noopener">Report it on GitHub</a> <span class="meta">(opens a pre-filled issue with these settings, so we can reproduce it)</span></p>`, "No strings: they didn't pass the safety check.");
  }
  const pieces = o.result.pieces;
  const hidden = !!o.check.blind?.length && o.check.leftoverShare >= 1; // every form left to sort is protected: these strings find nothing
  if (!pieces.length || hidden) { // or every IV is kept: numbers, and steps for pasting, would read as something to transfer
    const blind = (o.check.blind ?? []).map((label) => blindText(label, input));
    return noStrings(`<p class="warn"><b>Nothing to transfer.</b> ${o.check.leftoverShare > 0 && !hidden ? 'No search can pick out the few these settings don\'t keep without risking a keeper' : 'These settings keep every Pokémon they cover'}, so there is no string to paste.</p>
      ${[...warnings, ...o.result.warnings.filter((w) => !warnings.some((x) => x.startsWith(w.split(':')[0]))), ...blind].map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
      ${blind.length ? '' : '<p class="hint">To sort them, keep fewer IVs: a smaller number, or stricter stat limits.</p>'}`, 'Nothing to transfer with these settings.');
  }
  const words = input.words!, plain = plainEnglish();
  const tr = (t: string) => translateWith(t, words);
  if (!plain) {
    // Belt and braces: every word these strings use must have been answered in the word check.
    const ln = langNow();
    const used = [...usedWords([...pieces.map(coreOf), ...(input.own ?? [])])].filter((w) => w in WORD_INFO).filter((w) => (ln === 'english' ? gateWords().includes(w) : true));
    const st0 = standing(readWords(), ln, state.words, used);
    const open = isTrusted(ln) ? st0.open.filter((w) => isFix(ln, w)) : st0.open; // a language used without checking: only its fixes must be answered
    const st = { ...st0, open, ready: !open.length && !st0.wrong.length };
    if (!st.ready) {
      return noStrings(`<p class="warn">These strings use words not checked yet: ${esc(wordNames(langNow(), [...st.open, ...st.wrong]))}, so they aren't shown.</p>
        <p><a href="${esc(failureReportUrl('Strings used unchecked words', [...st.open, ...st.wrong]))}" target="_blank" rel="noopener">Report it on GitHub</a> <span class="meta">(opens a pre-filled issue with these settings)</span></p>`, 'No strings: some words are not checked yet.');
    }
  }
  let texts: string[];
  try { texts = pieces.map((p) => translatePiece(p, words)); } catch (e) {
    return noStrings(`<p class="warn">These strings can't be written in ${esc(langName(langNow()))}: ${esc((e as Error).message)}. Check the words under Game language.</p>`, 'No strings: check the words for your game language.');
  }
  const own = (input.own ?? []).filter(byStatsAlone);
  setModelPieces(pieces.map((p) => [coreOf(p), ...own].join('&')));
  setShownPieces(texts);
  const marks = copiedLately(texts);
  setShownNames(pieces.map((p) => { const names = p.note.replace(/: transfers only.*| in one string$/, '').split(', '); return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : listNames(names); }));
  setShownEach(o.check.each ?? {});
  const lang = langNow();
  setShownUserTerms(input.own ?? []);
  setShownKey(jobKey);
  if (askAtCopy) setRefusedFor(jobKey);
  state.targets.forEach((t, i) => { const el = document.querySelector(`[data-csum="${i}"]`), tp = plan(state, i).targets[i]; if (el && tp) el.textContent = cardSummary(t, tp.keepers.length, shownEach[displayName(tp.species)]); });
  state.targets.forEach((_, i) => ivCheck(i)); // the IV checker reports what these strings do
  const dexes = [...new Set(input.entries.flatMap((e) => e.scope))].sort((a, z) => a - z);
  // Same catch window as the strings, so the review shows what stays from this batch, not the whole collection.
  const reviewText = tr([dexes.join(','), ...input.extraTerms, `!#${REVIEW_TAG}`].join('&'));
  setExtraCopies([reviewText, `#${REVIEW_TAG}`]);
  const left = o.check.leftoverShare * 100;
  const levelsText = `${input.keeperLevels ? 'at any whole level from 1 to 35 (up to 45, as a Mighty Pokémon can be)' : 'at any level from 1 to 51'} while it is under its league's CP cap`;
  const all = [...o.result.warnings, ...warnings, ...(o.check.blind ?? []).map((label) => blindText(label, input))];
  const lstNow = plain ? null : langStanding();
  const none = lstNow ? lstNow.none : [];
  const otherGame = lang === 'english' && !/^en\b/i.test(navigator.language || 'en') ? '<div class="lang-note"><p class="warn">Is your game in another language? These strings are in English, and the game only reads search words in its own language, so a protection could fail. Set your game\'s language first.</p><button type="button" class="ghost" id="go-lang-box">Set my game\'s language</button></div>' : '';
  const langWarn = plain ? otherGame : none.length && !VERIFIED[lang]
    ? `<p class="warn lang-note">Not checked, you own none: ${esc(wordNames(lang, none))}. When you catch one, check its word under This device before transferring, or it could be selected.</p>` : '';
  const langNote = plain ? '' : lang === 'english' ? `<p class="hint lang-note">Written with your word fixes (${esc(wordNames('english', englishFixes()))}), which you checked in your game.</p>` : `<p class="hint lang-note">Written in ${esc(langName(lang))}${lstNow?.unchecked.length ? `, with words checked on a device (${esc(VERIFIED[lang] ?? '')})` : ', with words you checked in your game'}${fixesIn(lang).length ? ` and your ${fixesIn(lang).length === 1 ? 'fix' : 'fixes'} for ${esc(fixesIn(lang).map((w) => `${meaningOf(w)} (“${state.words[w]}”)`).join(', '))}` : ''}.</p>${none.length && VERIFIED[lang]
    ? `<p class="hint lang-note">You own none of these, so couldn't check them: ${esc(wordNames(lang, none))}. They were checked on a device by others (${esc(VERIFIED[lang])}).</p>` : ''}`;
  const byHand = marksKept(state);
  // A string for one batch must not be used on the next one: said on the string itself, which players also save in the game.
  // With one paste, the box right above it has already said the age and the species.
  const batch = !state.catchDays ? '' : input.keeperLevels
    ? `<p class="warn only-for">Only for Pokémon caught in the last ${daysText()} and <b>never powered up</b>. You can save it in the game to use again, but be careful: once you power one up, this can transfer it, even if it's a keeper.${byHand.favorite ? ' Favorite it' : byHand.tag ? ' Tag it' : ' Turn on Favorited under What to keep, and favorite it'} before you power it up, and it stays.</p>`
    : pieces.length < 2 ? '' : `<p class="meta only-for">Only selects Pokémon caught in the last ${daysText()}.</p>`;
  const cover = coverHtml(), risks = [...everyTagRisk(texts).values()];
  restoreLabels();
  drawResult(`
    <p class="meta" id="status" role="status"></p>
    <div class="facts">
      <div><b>${pieces.length}</b><span class="meta">${pieces.length === 1 ? 'paste' : 'pastes'}</span></div>
      <div><b>${left.toFixed(1)}%</b><span class="meta">left to check</span></div>
      <div><b>${n(total)}</b><span class="meta">keeper IVs</span></div>
    </div>
    <p class="ok">✓ Checked: no keeper under its CP cap is selected.</p>
    ${cover.off}${langWarn}${all.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
    ${clashHtml()}
    ${twoMegasHtml(input.entries, dexes, tr)}
    ${branchHtml()}${changedCopyHtml()}
    ${askFresh && state.catchDays ? `<div class="note-ask" id="ask-fresh-here"><p>${refusedFor === jobKey ? '<b class="warn">Not copied yet.</b> ' : ''}${freshAsk()} Is that true of all the ones you're sorting now? If not, just copy: these strings allow for any level.</p><div class="row"><button type="button" class="ghost small" id="fresh-yes">None of them were powered up</button></div></div>` : ''}
    ${beforeHtml(cover)}
    <ol class="pieces">${pieces.map((p, i) => `<li class="piece${marks[i] ? ' done' : ''}" data-key="${i}" id="piece-${i}">
      <div class="phead"><b>${pieces.length > 1 ? `Paste ${i + 1} of ${pieces.length}` : 'Paste this'}${marks[i] ? ' <span class="copied">· copied ✓</span>' : ''}</b><span class="meta">${n(texts[i].length)} of ${n(input.maxLen)} characters</span></div>
      ${pieces.length > 1 ? `<p class="meta">${esc(p.note)}</p>` : ''}${batch}
      <button type="button" class="sr" tabindex="-1" data-past="${i}">Skip the string text, to its Copy button</button>
      <code translate="no" id="p-${i}" tabindex="0" role="group" aria-label="${pieces.length > 1 ? `String ${i + 1}` : 'The string'}, ${n(texts[i].length)} characters">${esc(texts[i])}</code>
      ${tagAsk === i && tagsToAsk(texts).length ? tagNamesHtml(i) : `<button type="button" class="copy" data-copy="${i}">Copy${pieces.length > 1 ? ` paste ${i + 1}` : ''}</button>`}
      <p class="endcheck">After pasting, the search box must end with <code translate="no">${esc(ending(texts[i]))}</code>. If it doesn't, the paste was cut off: don't transfer.</p>
    </li>`).join('')}</ol>
    <p class="steps"><b>In the game:</b> copy, paste into the Pokémon search, check how it ends, tap Select All, transfer.</p>
    ${langNote}
    <details class="how-steps"${firstVisit ? ' open' : ''}><summary>Step by step in the game</summary>
      <ol class="tight">
        <li>Copy a string and paste it into the search bar of your Pokémon storage.</li>
        <li>Check that the search box ends with the text shown under the string. If it doesn't, don't transfer.</li>
        <li>Long-press any result, tap Select All, then transfer.</li>
        <li>Repeat for each paste if there is more than one.</li>
        <li>Legendary or Mythical? The game selects them in bulk only once you allow it in its settings.</li>
        <li>What remains could still be a keeper. Find its exact IVs, enter them under “Check one … IVs” on its card, and ${byHand.tag ? 'tag real keepers: later strings skip tagged Pokémon.' : byHand.favorite ? 'favorite real keepers: later strings skip favorites.' : 'mark real keepers. For later strings to skip them, turn on Favorited or Tagged under What to keep.'}</li>
      </ol>
    </details>
    ${o.fewest ? `<p class="hint">These take ${pieces.length} pastes. The fewest possible is ${o.fewest.pieces}, with ${(o.fewest.left * 100).toFixed(1)}% left: choose “Fewest pastes” under What to keep. Keeping fewer IVs per league lowers both.</p>` : ''}
    <details class="review"><summary>Want to look before you transfer? Tag, review, then transfer</summary>
      <ol class="tight">
        <li>Paste ${pieces.length > 1 ? 'each string above' : 'the string above'}, tap Select All, and add the tag <b translate="no">${REVIEW_TAG}</b> instead of transferring. (Create the tag the first time, and use it for nothing else. Rename any other tag that starts with “${asIs(REVIEW_TAG)}”, such as “${asIs(`${REVIEW_TAG} keepers`)}”: the search in the next step finds its Pokémon too, so you could transfer them.)</li>
        <li>Paste this to look at what will go. To keep one, ${byHand.favorite ? 'favorite it first' : 'turn on Favorited under What to keep and favorite it'}, then remove its ${asIs(REVIEW_TAG)} tag: without the favorite, the next round would tag it again.
          <code translate="no" class="mini">#${REVIEW_TAG}</code>
          <button type="button" class="ghost" data-xcopy="1">Copy ${asIs(`#${REVIEW_TAG}`)}</button></li>
        <li>Happy with what's left? Paste ${asIs(`#${REVIEW_TAG}`)} again, tap Select All, then transfer.</li>
      </ol>
      <p class="meta">To see what stays instead${state.catchDays ? `, from Pokémon caught in the last ${daysText()}` : ''}: your keepers and the ones left to check.</p>
      <code translate="no" class="mini">${esc(reviewText)}</code>
      <button type="button" class="ghost" data-xcopy="0">Copy review search</button>
    </details>
    <details class="stays"><summary>What stays, and what was checked</summary>
      ${cover.full}${eachHtml(o.check.each, left / 100)}${breakdownHtml(total, breakdown)}
      <h3 class="group">What was checked</h3>
      <p class="meta checked">No keeper IV matches any string, ${levelsText}, in every form the strings cover.</p>
    </details>
    <details class="tags-avoid"><summary>Tag names to avoid</summary>
      <p class="meta">The page can't see your tags. In the game, don't give one any of these names: with such a tag, strings from this page could transfer ${couldLose(risks)}.</p>
      <p class="meta names">${risksHtml(risks)}</p>
      <p class="meta">This is the full list, whatever you choose on this page. Some names only matter with other settings, or for strings you saved in the game before. Search terms you type yourself are added to it.</p>
      <p class="meta">${capitalsHtml(risks)} To check again after you add a tag: ${TAG_SEARCH_NOTE}</p>
      ${tagSearchHtml(risks, 4)}</details>
    <div id="upsell">${lastUpsell = compares.has(res.id) || !input || input.maxLen > ANDROID_SAFE ? upsellHtml(compares.get(res.id) ?? null, left, pieces.length) : lastUpsell}</div>`);
  bar(`${shadowsOf(state) === 'only' ? 'Shadow only · ' : ''}${pieces.length} ${pieces.length === 1 ? 'paste' : 'pastes'} · ${left.toFixed(1)}% left to check`);
  const summary = `Strings updated: ${pieces.length} ${pieces.length === 1 ? 'paste' : 'pastes'}, ${left.toFixed(1)}% left to check.`;
  const ask = askAtCopy && document.getElementById('ask-fresh-here');
  if (ask) {
    setAskAtCopy(false); lastSummary = summary;
    ask.scrollIntoView({ block: 'center' }); focusQuietly(document.getElementById('fresh-yes'));
    announce(ask.querySelector('p')!.textContent!);
  } else if (summary !== lastSummary) { lastSummary = summary; announce(summary); }
}

/** Tag for the review-first workflow. */
const REVIEW_TAG = 'sieve';
let lastSummary = '';
/** The hint on a longer limit, kept until the new one is known, so the page doesn't jump by two lines after every change. */
let lastUpsell = '';
/** Draws the strings section. */
export function drawResult(html: string) {
  clearTimeout(slowTimer);
  $('#status')?.replaceChildren(); // "Finding the best strings…" was put there over what was drawn, so paint() wouldn't clear it
  paint($('#result'), `<h2 id="result-h">Your search strings</h2>${html}`);
}

/**
 * No strings for these settings, and why: the one way to say so, wherever it is found out, so nothing from earlier
 * strings can be copied, and the bottom bar (which may be all a phone shows) says it too. fixes: how many things to fix.
 */
export function noStrings(html: string, short: string) {
  setLastInput(null);
  setShownPieces([]); setModelPieces([]); setExtraCopies([]);
  $('#result').classList.remove('busy');
  drawResult(html);
  bar(short);
  if (short !== lastSummary) { lastSummary = short; if (short) announce(short); }
}

/** The builder's files didn't arrive: say so and offer another try. A reload, because browsers may remember a failed import. */
export function builderFailed(job: Job) {
  if (job.id !== jobId) return; // the settings changed since, and that build speaks for itself
  noStrings(`<p class="warn">Couldn't load the part of IV Sieve that builds strings. Check your connection, then try again. Your settings are kept.</p>
    <button type="button" class="ghost" id="try-again">Try again</button>`, "Couldn't load the strings.");
}

/** Says so when nothing has come from the builder for a while: a file it needs may hang on a weak signal, without an error. */
const SLOW_BUILD_MS = 20_000;
let slowTimer = 0;
export function watchSlow(id: number) {
  clearTimeout(slowTimer);
  slowTimer = window.setTimeout(() => {
    const status = document.getElementById('status');
    if (id !== jobId || shown?.id === id || !status) return;
    status.innerHTML = 'Still working on your strings. If nothing comes, part of the page may not have arrived. <button type="button" class="ghost small" id="try-again">Try again</button>';
    bar('Still working on your strings…');
  }, SLOW_BUILD_MS);
}

/** Right after any change: show at once that the strings on screen are about to be replaced. */
export function markStale() {
  const out = document.getElementById('result');
  if (!out?.querySelector('.copy')) return;
  out.classList.add('stale');
  for (const b of out.querySelectorAll<HTMLButtonElement>('.copy,[data-xcopy]')) { b.setAttribute('aria-disabled', 'true'); tempLabel(b, 'Updating…'); }
  const t = document.getElementById('bar-text');
  if (t) t.textContent = 'Updating…';
}

/** New strings are on screen: their buttons work again. */
function restoreLabels() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#result button[aria-disabled]')) { b.removeAttribute('aria-disabled'); restoreLabel(b); }
}
