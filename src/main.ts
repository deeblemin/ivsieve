import { buildTransfer, bestStats, keepers, verify, ALL_IVS, DEFAULT_GUARDS, type Entry, type KeeperSpec, type Bound } from './engine';
import { SPECIES, dexInfo, familyDex, formTerms, inseparableForms, type SpeciesRow } from './data';

interface Target {
  species: string; league: 'little' | 'great' | 'ultra' | 'master'; maxLevel: 40 | 50; bestBuddy: boolean; family: boolean;
  atkMin: string; atkMax: string; defMin: string; defMax: string; hpMin: string; hpMax: string; productMin: string;
}
interface State { targets: Target[]; stars: boolean; guardsOn: boolean; guards: string; age0: boolean; maxLen: number }

const CAPS = { little: 500, great: 1500, ultra: 2500, master: null } as const;
const LEAGUE_NAMES = { little: 'Little League (500)', great: 'Great League (1500)', ultra: 'Ultra League (2500)', master: 'Master League (no cap)' };
const blank = (): Target => ({ species: '', league: 'great', maxLevel: 50, bestBuddy: true, family: true, atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '' });
const EXAMPLE: State = {
  targets: [{ ...blank(), species: 'azumarill', defMin: '133', hpMin: '190' }],
  stars: false, guardsOn: true, guards: DEFAULT_GUARDS.join('&'), age0: false, maxLen: 4500,
};

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const byId = new Map(SPECIES.map((s) => [s.id, s]));
const byName = new Map(SPECIES.map((s) => [s.name.toLowerCase(), s]));

function load(): State {
  try {
    const h = new URLSearchParams(location.search).get('s');
    if (h) return { ...EXAMPLE, ...JSON.parse(decodeURIComponent(escape(atob(h.replace(/-/g, '+').replace(/_/g, '/'))))) };
  } catch { /* fall through */ }
  try { const s = localStorage.getItem('ivsieve'); if (s) return { ...EXAMPLE, ...JSON.parse(s) }; } catch { /* ignore */ }
  return JSON.parse(JSON.stringify(EXAMPLE));
}
let state = load();
function save() {
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(state)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try { history.replaceState(null, '', `?s=${enc}`); } catch { /* sandboxed preview */ }
  try { localStorage.setItem('ivsieve', JSON.stringify(state)); } catch { /* ignore */ }
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const bound = (min: string, max: string): Bound | undefined => {
  const b: Bound = { min: num(min), max: num(max) };
  return b.min === undefined && b.max === undefined ? undefined : b;
};
function specOf(t: Target): KeeperSpec {
  return { cap: CAPS[t.league], maxLevel: t.maxLevel, bestBuddy: t.bestBuddy, atk: bound(t.atkMin, t.atkMax), def: bound(t.defMin, t.defMax), hp: bound(t.hpMin, t.hpMax), product: bound(t.productMin, '') };
}

const datalist = `<datalist id="species-list">${SPECIES.map((s) => `<option value="${esc(s.name)}">`).join('')}</datalist>`;

function renderTargets() {
  $('#targets').innerHTML = datalist + state.targets.map((t, i) => {
    const s = byId.get(t.species);
    return `<div class="card" data-i="${i}">
      <header><h2>${s ? esc(s.name) : 'Choose a species'}</h2>${state.targets.length > 1 ? `<button type="button" class="ghost" data-del="${i}">Remove</button>` : ''}</header>
      <div class="grid">
        <label>Species (what it evolves into)<input list="species-list" data-k="speciesName" value="${s ? esc(s.name) : ''}" placeholder="Type a name" autocomplete="off"></label>
        <label>League<select data-k="league">${Object.entries(LEAGUE_NAMES).map(([k, v]) => `<option value="${k}" ${t.league === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Max level<select data-k="maxLevel"><option value="50" ${t.maxLevel === 50 ? 'selected' : ''}>50</option><option value="40" ${t.maxLevel === 40 ? 'selected' : ''}>40</option></select></label>
      </div>
      <label class="check"><input type="checkbox" data-k="bestBuddy" ${t.bestBuddy ? 'checked' : ''}> Also keep Best Buddy spreads (level ${t.maxLevel + 1})</label>
      <label class="check"><input type="checkbox" data-k="family" ${t.family ? 'checked' : ''}> Apply to the whole evolution family</label>
      <fieldset><legend>Stats at the best level under the cap (leave blank for no limit)</legend>
        <div class="stats">
          <span></span><span class="hint">At least</span><span class="hint">At most</span>
          <span>Attack</span><input inputmode="decimal" data-k="atkMin" value="${esc(t.atkMin)}" aria-label="Attack at least"><input inputmode="decimal" data-k="atkMax" value="${esc(t.atkMax)}" aria-label="Attack at most">
          <span>Defense</span><input inputmode="decimal" data-k="defMin" value="${esc(t.defMin)}" aria-label="Defense at least"><input inputmode="decimal" data-k="defMax" value="${esc(t.defMax)}" aria-label="Defense at most">
          <span>HP</span><input inputmode="numeric" data-k="hpMin" value="${esc(t.hpMin)}" aria-label="HP at least"><input inputmode="numeric" data-k="hpMax" value="${esc(t.hpMax)}" aria-label="HP at most">
          <span>Stat product</span><input inputmode="decimal" data-k="productMin" value="${esc(t.productMin)}" aria-label="Stat product at least"><span></span>
        </div>
      </fieldset>
      <div class="hint" data-range="${i}"></div>
      <details><summary data-ksum="${i}">Matching IVs</summary><div class="scroll" data-klist="${i}"></div></details>
    </div>`;
  }).join('');
}

function renderOpts() {
  $('#opts').innerHTML = `<h2>Options</h2><div class="grid">
    <label class="check"><input type="checkbox" id="o-stars" ${state.stars ? 'checked' : ''}> Use star ratings too</label>
    <label class="check"><input type="checkbox" id="o-age0" ${state.age0 ? 'checked' : ''}> Only Pokémon caught in the last 24 hours</label>
    <label class="check"><input type="checkbox" id="o-guards" ${state.guardsOn ? 'checked' : ''}> Protect special Pokémon</label>
    <label>Max characters per paste (Android cuts at 5,000)<input type="number" id="o-max" min="60" max="4999" step="10" value="${state.maxLen}"></label>
  </div>
  <details><summary>Protected Pokémon (edit the terms)</summary><textarea id="o-glist" rows="3">${esc(state.guards)}</textarea>
  <p class="hint">Each term is excluded from every transfer string. Shadows, shinies, luckies, favorites and anything with a tag are protected by default.</p></details>`;
}

function rangeHint(s: SpeciesRow, t: Target): string {
  const st = ALL_IVS.map((iv) => bestStats(s.base, iv, CAPS[t.league], t.maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!st.length) return 'No IV combination fits under this cap.';
  const r = (k: 'atk' | 'def' | 'hp') => { const v = st.map((x) => x[k]); return `${Math.min(...v).toFixed(k === 'hp' ? 0 : 1)} to ${Math.max(...v).toFixed(k === 'hp' ? 0 : 1)}`; };
  return `Possible at level ${t.maxLevel}: Attack ${r('atk')}, Defense ${r('def')}, HP ${r('hp')}.`;
}

function compute() {
  const entries: Entry[] = [];
  const warnings: string[] = [];
  state.targets.forEach((t, i) => {
    const s = byId.get(t.species);
    const hint = document.querySelector(`[data-range="${i}"]`)!;
    if (!s) { hint.textContent = ''; return; }
    hint.textContent = rangeHint(s, t);
    const spec = specOf(t);
    const ks = keepers(s.base, spec);
    const label = `${s.name} (${LEAGUE_NAMES[t.league].split(' (')[0]})`;
    const scope = t.family ? familyDex(s) : [s.dex];
    entries.push({ label, scope, formTerms: formTerms(s, scope), keepers: ks });
    const others = inseparableForms(s);
    if (others.length) warnings.push(`${s.name}: the game can't tell these forms apart by search, so this string also applies to ${others.map((o) => o.name).join(', ')}. Their keepers are not considered.`);
    document.querySelector(`[data-ksum="${i}"]`)!.textContent = `Matching IVs: ${ks.length} of 4,096`;
    const rows = ks.map((iv) => {
      const b = bestStats(s.base, iv, spec.cap, t.maxLevel) ?? bestStats(s.base, iv, spec.cap, t.maxLevel + 1)!;
      return { iv, b };
    }).sort((a, z) => z.b.product - a.b.product).slice(0, 500);
    document.querySelector(`[data-klist="${i}"]`)!.innerHTML = ks.length ? `<table><thead><tr><th>IVs</th><th>Level</th><th>CP</th><th>Atk</th><th>Def</th><th>HP</th></tr></thead><tbody>${rows.map(({ iv, b }) => `<tr><td>${iv.join(' / ')}</td><td>${b.level}</td><td>${b.cp}</td><td>${b.atk.toFixed(2)}</td><td>${b.def.toFixed(2)}</td><td>${b.hp}</td></tr>`).join('')}</tbody></table>${ks.length > 500 ? '<p class="hint">Showing the top 500 by stat product.</p>' : ''}` : '<p class="hint">None.</p>';
  });

  const out = $('#result');
  if (!entries.length) { out.innerHTML = '<h2>Your search strings</h2><p class="hint">Choose a species to get started.</p>'; return; }
  const guards = state.guardsOn ? state.guards.split('&').map((g) => g.trim()).filter(Boolean) : [];
  const res = buildTransfer(entries, { useStars: state.stars, guards, extraTerms: state.age0 ? ['age0'] : [], maxLen: Math.min(4999, Math.max(60, state.maxLen || 4500)) });
  const v = verify(entries, res.pieces, dexInfo);
  const all = [...res.warnings, ...warnings];
  const total = entries.reduce((n, e) => n + e.keepers.length, 0);
  if (!v.ok) {
    out.innerHTML = `<h2>Your search strings</h2><p class="warn">Safety check failed, so no string is shown. Please report this with a link to this page.</p>`;
    console.error(v.failures);
    return;
  }
  out.innerHTML = `<h2>Your search strings</h2>
    <div class="facts"><div><b>${total.toLocaleString()}</b><span class="meta">keeper IV combinations</span></div>
    <div><b>${res.pieces.length}</b><span class="meta">${res.pieces.length === 1 ? 'paste' : 'pastes'}</span></div>
    <div><b>${(v.leftoverShare * 100).toFixed(1)}%</b><span class="meta">of other catches left to check</span></div></div>
    <p class="ok">Checked: none of the ${total.toLocaleString()} keeper IVs matches, at any level from 1 to 51.</p>
    ${all.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
    ${res.pieces.map((p, i) => `<div class="piece"><div class="meta">${res.pieces.length > 1 ? `Piece ${i + 1} of ${res.pieces.length} · ` : ''}${esc(p.note)}</div>
      <code id="p-${i}">${esc(p.text)}</code>
      <div class="row"><button type="button" class="copy" data-copy="${i}">Copy</button><span class="meta">${p.text.length.toLocaleString()} characters</span></div></div>`).join('')}`;
  (out as HTMLElement & { _pieces?: string[] })._pieces = res.pieces.map((p) => p.text);
}

function refresh(full = false) {
  if (full) { renderTargets(); renderOpts(); }
  save();
  compute();
}

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const card = el.closest<HTMLElement>('.card');
  if (card && el.dataset.k) {
    const t = state.targets[+card.dataset.i!];
    const k = el.dataset.k;
    if (k === 'speciesName') {
      const s = byName.get(el.value.trim().toLowerCase());
      if (!s) return;
      t.species = s.id;
      card.querySelector('h2')!.textContent = s.name;
    } else if (el.type === 'checkbox') (t as unknown as Record<string, boolean>)[k] = el.checked;
    else if (k === 'maxLevel') { t.maxLevel = +el.value as 40 | 50; return refresh(true); }
    else (t as unknown as Record<string, string>)[k] = el.value;
    return refresh();
  }
  if (el.id === 'o-stars') state.stars = el.checked;
  if (el.id === 'o-age0') state.age0 = el.checked;
  if (el.id === 'o-guards') state.guardsOn = el.checked;
  if (el.id === 'o-max') state.maxLen = +el.value;
  if (el.id === 'o-glist') state.guards = el.value;
  refresh();
});
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.id === 'add') { state.targets.push(blank()); return refresh(true); }
  if (b.dataset.del) { state.targets.splice(+b.dataset.del, 1); return refresh(true); }
  if (b.dataset.copy) {
    const text = ($('#result') as HTMLElement & { _pieces?: string[] })._pieces?.[+b.dataset.copy] ?? '';
    navigator.clipboard.writeText(text).then(() => { b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1200); }, () => { b.textContent = 'Select the text to copy'; });
  }
});
refresh(true);
