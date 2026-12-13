import { buildTransfer, bestStats, keepers, topKeepers, functionalHundos, verify, ALL_IVS, HUNDO, NUNDO, type Entry, type KeeperSpec, type Bound, type IV, type RankBy } from './engine';
import { SPECIES, dexInfo, familyDex, formTerms, inseparableForms, type SpeciesRow } from './data';

type League = 'little' | 'great' | 'ultra' | 'master';
interface Rule {
  league: League; maxLevel: 40 | 50; bestBuddy: boolean; mode: 'top' | 'stats'; rankBy: RankBy; topN: string;
  atkMin: string; atkMax: string; defMin: string; defMax: string; hpMin: string; hpMax: string; productMin: string;
}
interface Target { species: string; family: boolean; rules: Rule[] }
interface State {
  targets: Target[]; stars: boolean; age0: boolean; maxLen: number;
  keepHundo: boolean; keepFunctional: boolean; keepNundo: boolean;
  guardsOff: string[];   // protection terms the user switched off
  extraGuards: string;   // extra terms to exclude, joined by "&"
}

const GUARD_LABELS: [term: string, label: string][] = [
  ['!shiny', 'Shiny'], ['!lucky', 'Lucky'], ['!shadow', 'Shadow'], ['!purified', 'Purified'],
  ['!@special', 'Knows a special move (Community Day, legacy, Elite TM)'], ['!favorite', 'Favorited'],
  ['!#', 'Tagged (any tag)'], ['!costume', 'Costume'], ['!legendary', 'Legendary'], ['!mythical', 'Mythical'],
  ['!xxl', 'XXL'], ['!xxs', 'XXS'], ['!background', 'Special background'], ['!locationbackground', 'Location background'],
  ['!dynamax', 'Dynamax'], ['!gigantamax', 'Gigantamax'], ['!hypertraining', 'Hyper trained'],
];

const CAPS = { little: 500, great: 1500, ultra: 2500, master: null } as const;
const LEAGUE_NAMES: Record<League, string> = { little: 'Little League (500)', great: 'Great League (1500)', ultra: 'Ultra League (2500)', master: 'Master League (no cap)' };
const SHORT: Record<League, string> = { little: 'Little', great: 'Great', ultra: 'Ultra', master: 'Master' };
const rule = (league: League = 'great'): Rule => ({ league, maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '' });
const blank = (): Target => ({ species: '', family: true, rules: [rule('great')] });
const EXAMPLE: State = {
  targets: [{ species: 'azumarill', family: true, rules: [rule('great'), rule('ultra')] }],
  stars: false, age0: false, maxLen: 4500,
  keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '',
};

/** Older saved states had one league per target; convert them. */
function migrate(st: State): State {
  st.targets = st.targets.map((t) => {
    const old = t as unknown as Rule & { species: string; family: boolean; rules?: Rule[] };
    if (old.rules) return t;
    const { species, family, ...r } = old;
    return { species, family, rules: [{ ...rule(), ...r, mode: 'stats' }] };
  });
  return st;
}

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const byId = new Map(SPECIES.map((s) => [s.id, s]));
const byName = new Map(SPECIES.map((s) => [s.name.toLowerCase(), s]));

function load(): State {
  try {
    const h = new URLSearchParams(location.search).get('s');
    if (h) return migrate({ ...EXAMPLE, ...JSON.parse(decodeURIComponent(escape(atob(h.replace(/-/g, '+').replace(/_/g, '/'))))) });
  } catch { /* fall through */ }
  try { const s = localStorage.getItem('ivsieve2'); if (s) return migrate({ ...EXAMPLE, ...JSON.parse(s) }); } catch { /* ignore */ }
  return JSON.parse(JSON.stringify(EXAMPLE));
}
let state = load();
function save() {
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(state)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try { history.replaceState(null, '', `?s=${enc}`); } catch { /* sandboxed preview */ }
  try { localStorage.setItem('ivsieve2', JSON.stringify(state)); } catch { /* ignore */ }
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const bound = (min: string, max: string): Bound | undefined => {
  const b: Bound = { min: num(min), max: num(max) };
  return b.min === undefined && b.max === undefined ? undefined : b;
};
function specOf(t: Rule): KeeperSpec {
  return { cap: CAPS[t.league], maxLevel: t.maxLevel, bestBuddy: t.bestBuddy, atk: bound(t.atkMin, t.atkMax), def: bound(t.defMin, t.defMax), hp: bound(t.hpMin, t.hpMax), product: bound(t.productMin, '') };
}

const datalist = `<datalist id="species-list">${SPECIES.map((s) => `<option value="${esc(s.name)}">`).join('')}</datalist>`;
const opt = (v: string, label: string, cur: string) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;

function ruleHtml(r: Rule, ti: number, ri: number, count: number): string {
  const k = (name: string) => `data-t="${ti}" data-r="${ri}" data-k="${name}"`;
  return `<div class="rule">
    <div class="grid">
      <label>League<select ${k('league')}>${(Object.keys(LEAGUE_NAMES) as League[]).map((l) => opt(l, LEAGUE_NAMES[l], r.league)).join('')}</select></label>
      <label>Keep<select ${k('mode')}>${opt('top', 'Top N IVs', r.mode)}${opt('stats', 'Custom stat limits', r.mode)}</select></label>
      ${r.mode === 'top' ? `
      <label>Ranked by<select ${k('rankBy')}>${opt('product', 'Stat product', r.rankBy)}${opt('bulk', 'Bulk (Def × HP)', r.rankBy)}</select></label>
      <label>N<input inputmode="numeric" ${k('topN')} value="${esc(r.topN)}"></label>` : ''}
      <label>Max level<select ${k('maxLevel')}>${opt('50', '50', String(r.maxLevel))}${opt('40', '40', String(r.maxLevel))}</select></label>
    </div>
    <label class="check"><input type="checkbox" ${k('bestBuddy')} ${r.bestBuddy ? 'checked' : ''}> Also keep Best Buddy spreads (level ${r.maxLevel + 1})</label>
    ${r.mode === 'stats' ? `<fieldset><legend>Stats at the best level under the cap (blank = no limit)</legend>
      <div class="stats">
        <span></span><span class="hint">At least</span><span class="hint">At most</span>
        <span>Attack</span><input inputmode="decimal" ${k('atkMin')} value="${esc(r.atkMin)}" aria-label="Attack at least"><input inputmode="decimal" ${k('atkMax')} value="${esc(r.atkMax)}" aria-label="Attack at most">
        <span>Defense</span><input inputmode="decimal" ${k('defMin')} value="${esc(r.defMin)}" aria-label="Defense at least"><input inputmode="decimal" ${k('defMax')} value="${esc(r.defMax)}" aria-label="Defense at most">
        <span>HP</span><input inputmode="numeric" ${k('hpMin')} value="${esc(r.hpMin)}" aria-label="HP at least"><input inputmode="numeric" ${k('hpMax')} value="${esc(r.hpMax)}" aria-label="HP at most">
        <span>Stat product</span><input inputmode="decimal" ${k('productMin')} value="${esc(r.productMin)}" aria-label="Stat product at least"><span></span>
      </div></fieldset><div class="hint" data-range="${ti}-${ri}"></div>` : ''}
    <div class="row">${count > 1 ? `<button type="button" class="ghost" data-delrule="${ti}-${ri}">Remove this league</button>` : ''}</div>
  </div>`;
}

function renderTargets() {
  $('#targets').innerHTML = datalist + state.targets.map((t, i) => {
    const s = byId.get(t.species);
    const used = new Set(t.rules.map((r) => r.league));
    const free = (Object.keys(LEAGUE_NAMES) as League[]).filter((l) => !used.has(l));
    return `<div class="card" data-i="${i}">
      <header><h2>${s ? esc(s.name) : 'Choose a species'}</h2>${state.targets.length > 1 ? `<button type="button" class="ghost" data-del="${i}">Remove</button>` : ''}</header>
      <div class="grid">
        <label>Species (what it evolves into)<input list="species-list" data-t="${i}" data-k="speciesName" value="${s ? esc(s.name) : ''}" placeholder="Type a name" autocomplete="off"></label>
      </div>
      <label class="check"><input type="checkbox" data-t="${i}" data-k="family" ${t.family ? 'checked' : ''}> Apply to the whole evolution family</label>
      ${t.rules.map((r, ri) => ruleHtml(r, i, ri, t.rules.length)).join('')}
      <div class="row">${free.map((l) => `<button type="button" data-addrule="${i}" data-league="${l}">Add ${SHORT[l]} League</button>`).join('')}</div>
      <details><summary data-ksum="${i}">Matching IVs</summary><div class="scroll" data-klist="${i}"></div></details>
    </div>`;
  }).join('');
}

function renderOpts() {
  $('#opts').innerHTML = `<h2>Options</h2>
  <div class="grid">
    <label class="check"><input type="checkbox" id="o-hundo" ${state.keepHundo ? 'checked' : ''}> Always keep hundos (15/15/15)</label>
    <label class="check"><input type="checkbox" id="o-func" ${state.keepFunctional ? 'checked' : ''}> Always keep functional hundos</label>
    <label class="check"><input type="checkbox" id="o-nundo" ${state.keepNundo ? 'checked' : ''}> Always keep nundos (0/0/0)</label>
  </div>
  <p class="hint">A functional hundo is 15/15/14 (or lower HP) with exactly the same stats as a hundo at level 50, or 51 with Best Buddy, because HP rounds down.</p>
  <div class="grid">
    <label class="check"><input type="checkbox" id="o-stars" ${state.stars ? 'checked' : ''}> Use star ratings too</label>
    <label class="check"><input type="checkbox" id="o-age0" ${state.age0 ? 'checked' : ''}> Only Pokémon caught in the last 24 hours</label>
    <label>Max characters per paste (Android cuts at 5,000)<input type="number" id="o-max" min="60" max="4999" step="10" value="${state.maxLen}"></label>
  </div>
  <h3>Never transfer Pokémon that are…</h3>
  <div class="grid guards">${GUARD_LABELS.map(([term, label]) => `<label class="check"><input type="checkbox" data-guard="${esc(term)}" ${state.guardsOff.includes(term) ? '' : 'checked'}> ${esc(label)}</label>`).join('')}</div>
  <label>Other search terms to exclude, separated by &amp; (for example !traded&amp;!#pvp)<input id="o-extra" value="${esc(state.extraGuards)}" autocomplete="off"></label>`;
}

function rangeHint(s: SpeciesRow, r: Rule): string {
  const st = ALL_IVS.map((iv) => bestStats(s.base, iv, CAPS[r.league], r.maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!st.length) return 'No IV combination fits under this cap.';
  const f = (k: 'atk' | 'def' | 'hp') => { const v = st.map((x) => x[k]); return `${Math.min(...v).toFixed(k === 'hp' ? 0 : 1)} to ${Math.max(...v).toFixed(k === 'hp' ? 0 : 1)}`; };
  return `Possible at level ${r.maxLevel}: Attack ${f('atk')}, Defense ${f('def')}, HP ${f('hp')}.`;
}

function ruleKeepers(s: SpeciesRow, r: Rule): IV[] {
  if (r.mode === 'top') return topKeepers(s.base, CAPS[r.league], r.maxLevel, r.bestBuddy, Math.max(0, Math.floor(Number(r.topN) || 0)), r.rankBy);
  return keepers(s.base, specOf(r));
}

function compute() {
  const entries: Entry[] = [];
  const warnings: string[] = [];
  state.targets.forEach((t, i) => {
    const s = byId.get(t.species);
    if (!s) return;
    const why = new Map<string, string[]>();
    const add = (ivs: IV[], tag: string) => ivs.forEach((iv) => { const k = iv.join('/'); why.set(k, [...(why.get(k) ?? []), tag]); });
    t.rules.forEach((r, ri) => {
      const hint = document.querySelector(`[data-range="${i}-${ri}"]`);
      if (hint) hint.textContent = rangeHint(s, r);
      const ks = ruleKeepers(s, r);
      add(ks, `${SHORT[r.league]}${r.mode === 'top' ? ` top ${r.topN}` : ''}`);
      if (!ks.length) warnings.push(`${s.name}, ${SHORT[r.league]} League: no IV combination meets these requirements.`);
      if (ks.length === 4096) warnings.push(`${s.name}, ${SHORT[r.league]} League: every IV combination qualifies${r.mode === 'stats' ? ' (no stat limits are set yet)' : ''}, so nothing of this species can be transferred.`);
    });
    if (state.keepHundo) add([HUNDO], 'Hundo');
    if (state.keepFunctional) {
      const fh = [...functionalHundos(s.base, 50), ...functionalHundos(s.base, 51)];
      add([...new Map(fh.filter((iv) => iv[2] !== 15).map((iv) => [iv.join(','), iv])).values()], 'Functional hundo');
    }
    if (state.keepNundo) add([NUNDO], 'Nundo');
    const ks = [...why.keys()].map((k) => k.split('/').map(Number) as unknown as IV);
    const scope = t.family ? familyDex(s) : [s.dex];
    entries.push({ label: s.name, scope, formTerms: formTerms(s, scope), keepers: ks });
    const others = inseparableForms(s);
    if (others.length) warnings.push(`${s.name}: the game can't tell these forms apart by search, so this string also applies to ${others.map((o) => o.name).join(', ')}. Their keepers are not considered.`);
    document.querySelector(`[data-ksum="${i}"]`)!.textContent = `Matching IVs: ${ks.length} of 4,096`;
    const rows = ks.map((iv) => {
      const r0 = t.rules[0];
      const b = r0 ? bestStats(s.base, iv, CAPS[r0.league], r0.maxLevel + (r0.bestBuddy ? 1 : 0)) : null;
      return { iv, b, tags: why.get(iv.join('/'))! };
    }).sort((a, z) => (z.b?.product ?? 0) - (a.b?.product ?? 0)).slice(0, 500);
    document.querySelector(`[data-klist="${i}"]`)!.innerHTML = ks.length ? `<table><thead><tr><th>IVs</th><th>Kept for</th><th>${t.rules[0] ? SHORT[t.rules[0].league] + ' CP' : 'CP'}</th></tr></thead><tbody>${rows.map(({ iv, b, tags }) => `<tr><td>${iv.join(' / ')}</td><td>${esc(tags.join(', '))}</td><td>${b ? b.cp : ''}</td></tr>`).join('')}</tbody></table>${ks.length > 500 ? '<p class="hint">Showing 500.</p>' : ''}` : '<p class="hint">None.</p>';
  });

  const out = $('#result');
  if (!entries.length) { out.innerHTML = '<h2>Your search strings</h2><p class="hint">Choose a species to get started.</p>'; return; }
  const guards = [
    ...GUARD_LABELS.map(([t]) => t).filter((t) => !state.guardsOff.includes(t)),
    ...state.extraGuards.split('&').map((g) => g.trim()).filter(Boolean),
  ];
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

const STRUCTURAL = new Set(['mode', 'maxLevel', 'league']);
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const k = el.dataset.k;
  if (k && el.dataset.t !== undefined) {
    const t = state.targets[+el.dataset.t];
    if (el.dataset.r === undefined) {
      if (k === 'speciesName') {
        const s = byName.get(el.value.trim().toLowerCase());
        if (!s) return;
        t.species = s.id;
        el.closest('.card')!.querySelector('h2')!.textContent = s.name;
      } else if (k === 'family') t.family = el.checked;
      return refresh();
    }
    const r = t.rules[+el.dataset.r] as unknown as Record<string, unknown>;
    if (el.type === 'checkbox') r[k] = el.checked;
    else if (k === 'maxLevel') r[k] = +el.value;
    else r[k] = el.value;
    return refresh(STRUCTURAL.has(k));
  }
  if (el.dataset.guard) {
    const g = el.dataset.guard;
    state.guardsOff = el.checked ? state.guardsOff.filter((x) => x !== g) : [...state.guardsOff, g];
    return refresh();
  }
  if (el.id === 'o-extra') { state.extraGuards = el.value; return refresh(); }
  const map: Record<string, keyof State> = { 'o-stars': 'stars', 'o-age0': 'age0', 'o-hundo': 'keepHundo', 'o-func': 'keepFunctional', 'o-nundo': 'keepNundo' };
  if (map[el.id]) (state as unknown as Record<string, unknown>)[map[el.id]] = el.checked;
  if (el.id === 'o-max') state.maxLen = +el.value;
  refresh();
});
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.id === 'add') { state.targets.push(blank()); return refresh(true); }
  if (b.dataset.del) { state.targets.splice(+b.dataset.del, 1); return refresh(true); }
  if (b.dataset.addrule) { state.targets[+b.dataset.addrule].rules.push(rule(b.dataset.league as League)); return refresh(true); }
  if (b.dataset.delrule) { const [ti, ri] = b.dataset.delrule.split('-').map(Number); state.targets[ti].rules.splice(ri, 1); return refresh(true); }
  if (b.dataset.copy) {
    const text = ($('#result') as HTMLElement & { _pieces?: string[] })._pieces?.[+b.dataset.copy] ?? '';
    navigator.clipboard.writeText(text).then(() => { b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1200); }, () => { b.textContent = 'Select the text to copy'; });
  }
});
refresh(true);
