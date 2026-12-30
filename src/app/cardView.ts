/* The species cards: drawing them, and the note under each species box. */
import { bothNames, coveredLine, displayName } from '../data';
import { capHtml, evoHtml, famText, room } from './cardNotes';
import { cardOpen, isOpen, keyOf, moreOpen } from './cardState';
import { cardSummary, leaguesHtml, moreLabel, onlyText, prose, setOnlyTapped } from './cardText';
import { addLeague, dropRules } from './cards';
import { $, announce, check, esc, opt } from './dom';
import { forAll } from './kind';
import { paint } from './paint';
import { byId } from './plan';
import { firstVisit, page, state } from './session';
import { CAPS, inLeague, MAX_RULES, shadowsOf, SHORT, spreadName, type League, type Rule, type Shadows, type Target } from './state';
import { withUndo } from './undo';

export function renderTargets(fresh = false) {
  if (state.all) return forAll?.renderAll(fresh);
  paint($('#targets'), state.targets.map((t, i) => {
    const s = byId.get(t.species);
    if (!t.species) cardOpen.set(t, true); // stays open once a species is picked in it
    const open = isOpen(t), many = state.targets.length > 1;
    const part = `data-part="${i}"${open ? '' : ' hidden'}`;
    const title = s ? esc(bothNames(s)) : 'Choose a species';
    const evo = evoHtml(i), fam = famText(i);
    const bare = (html: string) => (html.includes('<button') ? '' : ' bare'); // a closed card keeps only the notes with something to add
    const twin = s ? state.targets.findIndex((x, k) => k !== i && x.species === s.id) : -1; // allowed (spreads can differ), but said
    return `<div class="card${open ? '' : ' closed'}" data-key="${keyOf(t)}" data-i="${i}">
      <header><h3>${many ? `<button type="button" class="card-toggle" id="card-h-${i}" data-toggle="${i}" aria-expanded="${open}" aria-controls="card-b-${i}">${title}</button>` : `<span id="card-h-${i}" tabindex="-1">${title}</span>`}</h3></header>
      ${t.species && !s ? '<p class="warn">This species isn\'t in our data, so nothing is sorted. Pick another, or remove the card.</p>' : ''}
      <p class="card-sum" data-csum="${i}"${open ? ' hidden' : ''}>${esc(cardSummary(t))}</p>
      <div id="card-b-${i}" ${part}>
      <div class="combo">
        <label for="sp-${i}">Species you're sorting for (its evolved form)</label>
        <input id="sp-${i}" role="combobox" aria-expanded="false" aria-controls="sl-${i}" aria-autocomplete="list" data-t="${i}" data-k="speciesName" value="${s ? esc(displayName(s)) : ''}" placeholder="Type a name, e.g. Medicham" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="shint-${i} evo-${i} cap-${i}">
        <ul class="suggest" id="sl-${i}" role="listbox" aria-label="Matching species" hidden></ul>
      </div>
      <p class="hint" data-key="note" data-shint id="shint-${i}"></p>
      ${shadowHint(t, i)}
      ${twin >= 0 ? `<p class="hint twin">${esc(displayName(s!))} is already on your list. <button type="button" class="ghost small" data-goto="${twin}">Go to it</button></p>` : ''}
      </div>
      <div class="hint evo${bare(evo)}" data-key="evo" data-evo="${i}" id="evo-${i}">${evo}</div>
      <div ${part}>
      ${firstVisit && i === 0 ? `<p class="example-note" role="note">This is an example to start from. Type the species you're sorting above. <button type="button" class="ghost small" id="dismiss-example">Got it</button></p>` : ''}
      ${leaguesHtml(t, i)}
      ${s && coveredLine(s.mega ? byId.get(s.mega) ?? s : s).length === 1 ? '' : check(`data-t="${i}" data-k="family"`, t.family, 'Also cover its earlier evolutions')}
      </div>
      <div class="hint fam${fam.includes('class="evo-adds"') ? '' : ' bare'}" data-key="fam" data-fam="${i}">${fam}</div>
      <div ${part}>
      <div class="hint evo" data-key="cap" id="cap-${i}">${capHtml(i)}</div>
      ${t.rules.map((_, ri) => ruleHtml(t.rules, i, ri)).join('')}
      <details><summary data-ksum="${i}">Keeper IVs</summary><div data-klist="${i}"></div></details>
      <details class="ivcheck"><summary>Check one ${s ? esc(prose(s.mega ? byId.get(s.mega) ?? s : s)) : 'Pokémon'}'s IVs</summary>
        <div class="ivrow">${['Attack', 'Defense', 'HP'].map((x, j) => `<label>${x}<input inputmode="numeric" maxlength="2" data-iv="${i}-${j}" placeholder="0-15"></label>`).join('')}</div>
        <p class="hint" data-ivout="${i}" aria-live="polite">Enter three IVs from 0 to 15.</p>
      </details>
      </div>
      ${many ? `<div class="row end" ${part}><button type="button" class="ghost" data-del="${i}" aria-label="Remove this species${s ? `: ${esc(displayName(s))}` : ''}">Remove this species</button></div>` : ''}
    </div>`;
  }), fresh);
  state.targets.forEach(drawNote);
  $('#list-top').hidden = state.targets.length < 2;
  $<HTMLButtonElement>('#add-top').disabled = !room();
  // The list's own add button sits outside the cards: off, with the reason, once the list is full.
  $<HTMLButtonElement>('#add').disabled = !room();
  $('#add-full').hidden = room() > 0;
  $('#add').textContent = '+ Add another species';
}

export function ruleHtml(rules: Rule[], ti: number, ri: number): string {
  const r = rules[ri];
  const name = spreadName(rules, ri);
  const k = (name: string) => `data-t="${ti}" data-r="${ri}" data-k="${name}"`;
  const statRow = (label: string, a: string, b: string | null, mode: string) => `<span>${label}</span>
    <input inputmode="${mode}" ${k(a)} value="${esc((r as unknown as Record<string, string>)[a])}" aria-label="${label} at least">
    ${b ? `<input inputmode="${mode}" ${k(b)} value="${esc((r as unknown as Record<string, string>)[b])}" aria-label="${label} at most">` : '<span></span>'}`;
  return `<div class="rule" data-key="${keyOf(r)}" role="group" aria-label="${inLeague(name)}">
    <p class="rhead">${inLeague(name)}</p>
    <div class="grid fixed">
      <label>Keep<select ${k('mode')}>${opt('top', 'The best IVs', r.mode)}${opt('stats', 'Custom limits', r.mode)}</select></label>
      ${r.mode === 'top' ? `
      <label>Ranked by<select ${k('rankBy')}>${opt('product', 'Stat product', r.rankBy)}${opt('bulk', 'Bulk (Def×HP)', r.rankBy)}</select></label>
      <label>How many<input inputmode="numeric" ${k('topN')} value="${esc(r.topN)}"></label>` : ''}
    </div>
    <details class="more" data-more="${ti}-${ri}"${moreOpen.has(r) ? ' open' : ''}><summary>${esc(moreLabel(r))}</summary>
    <div class="grid">
      ${r.mode === 'top' ? `<label>Min Attack (optional)<input inputmode="decimal" ${k('topAtkMin')} value="${esc(r.topAtkMin)}" placeholder="e.g. a breakpoint" aria-describedby="atk-help-${ti}-${ri}"></label>` : ''}
      ${r.league !== 'master' ? `<label>Min CP (optional)<input inputmode="numeric" ${k('cpMin')} value="${esc(r.cpMin)}" placeholder="e.g. ${CAPS[r.league]! - 10}"></label>` : ''}
      <label>Max level<select ${k('maxLevel')}>${opt('50', '50', String(r.maxLevel))}${opt('40', '40', String(r.maxLevel))}</select></label>
    </div>
    ${r.mode === 'top' ? `<p class="meta" id="atk-help-${ti}-${ri}">With a Min Attack, only IVs are counted that reach that Attack at the best level under the cap: for example, the bulkiest that hit a breakpoint.</p>` : ''}
    ${check(k('bestBuddy'), r.bestBuddy, `Also keep the best as a Best Buddy (up to level ${esc(String(r.maxLevel + 1))})`)}
    <div class="row"><button type="button" class="ghost" data-duprule="${ti}-${ri}"${rules.length < MAX_RULES ? '' : ' disabled'}>Add a second ${inLeague(SHORT[r.league])} rule</button></div>
    </details>
    ${r.mode === 'stats' ? `<fieldset><legend>Stats at the best level under the cap (blank = no limit)</legend>
      <div class="stats">
        <span></span><span class="hint">At least</span><span class="hint">At most</span>
        ${statRow('Attack', 'atkMin', 'atkMax', 'decimal')}${statRow('Defense', 'defMin', 'defMax', 'decimal')}
        ${statRow('HP', 'hpMin', 'hpMax', 'numeric')}${statRow('Stat product', 'productMin', null, 'decimal')}${statRow('Bulk product', 'bulkMin', null, 'decimal')}
      </div></fieldset><p class="hint" data-range="${ti}-${ri}"></p>` : ''}
    ${rules.length > 1 ? `<div class="row"><button type="button" class="ghost" data-delrule="${ti}-${ri}" aria-label="Remove ${inLeague(name)}">Remove</button></div>` : ''}
  </div>`;
}

/** Show a card open or closed. */
export function showCard(i: number, open: boolean) {
  const t = state.targets[i];
  if (!t) return;
  cardOpen.set(t, open);
  renderTargets();
}

/** The switch for a league on a card. Turning one off lets its keepers go, so that comes with Undo. */
export function toggleLeague(i: number, l: League) {
  const t = state.targets[i], here = t.rules.filter((r) => r.league === l).length;
  setOnlyTapped(null);
  if (!here) { if (t.rules.length < MAX_RULES) { addLeague(t, l); page.refresh(true); } return; }
  if (here < t.rules.length) withUndo(`${inLeague(SHORT[l])} is off, so its best are no longer kept.`, () => dropRules(t, (r) => r.league === l));
  else { setOnlyTapped(t); page.draw(); announce(onlyText(l)); }
}

export const SHADOW_CHOICES: [Shadows, string][] = [['none', 'Leave out'], ['both', 'Include'], ['only', 'Only these']];
/** Cards whose species was typed as "Shadow …": the choice that asks for is made elsewhere, so it is offered right there. */
export const typedShadow = new WeakSet<Target>();
function shadowHint(t: Target, i: number): string {
  if (!typedShadow.has(t)) return '';
  const now = shadowsOf(state);
  return `<div class="hint" data-key="shadow" id="shadow-${i}" role="group" aria-label="Shadow Pokémon">Shadow Pokémon, for every species here:<div class="row">${
    SHADOW_CHOICES.map(([v, l]) => `<button type="button" class="ghost small" data-shadows="${v}" aria-pressed="${v === now}">${l}</button>`).join('')}</div></div>`;
}

/* ---------- the note under the species box ---------- */
/**
 * What is said there is worked out each time the cards are drawn, from the settings as they are then: a note that names the species
 * in use, or counts the others, can't outlive what it says. A card's note goes when its species is picked. Drawn apart from the
 * cards, so that saying something while a name is typed doesn't work out every card again.
 */
interface Note { text: (t: Target, i: number) => string; warn?: boolean }
export const notes = new WeakMap<Target, Note>();
export function drawNote(t: Target, i: number) {
  const p = $(`#shint-${i}`), note = notes.get(t);
  if (!p) return; // its card isn't drawn yet
  paint(p, note?.text(t, i) ?? '');
  p.classList.toggle('warn', !!note?.warn);
}

export function setNote(t: Target | undefined, text?: string | Note['text'], warn = false) {
  if (!t) return;
  if (text) notes.set(t, { text: typeof text === 'string' ? () => text : text, warn }); else notes.delete(t);
  drawNote(t, state.targets.indexOf(t));
}

export const nameNow = (t: Target) => { const s = byId.get(t.species); return s ? esc(displayName(s)) : ''; };
