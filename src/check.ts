import './check.css';
import { startAnalytics } from './app/analytics';
import { CHECK_GUARDS as DEFAULT_GUARDS, LANGUAGES, TERMS_BUILT, translate } from './app/i18n';

/** A string shaped like IV Sieve's own: family numbers, the default protections, age, appraisal, stars, CP and HP. */
const SAMPLE = '183,184,298&!shiny&!lucky&!favorite&!shadow&!purified&!costume&!#&!xxs&!xxl&!background&!specialbackground&!locationbackground&!hypertraining&!gigantamax&!dynamax&!@special&age0-6&0-1attack,3*,4*&cp-1500,hp-150';

const words = DEFAULT_GUARDS.map((g) => g.slice(1)).filter((w) => w !== '#');
const ROWS: [id: string, label: string, text: string][] = [
  ['protect', 'Every protection, excluded', DEFAULT_GUARDS.join('&')],
  ['positive', 'Every protection, included', words.join(',')],
  ['appraisal', 'Appraisal bars', '0-1attack,4defense,2-3hp'],
  ['stars', 'Stars', '3*,4*'],
  ['cphp', 'CP and HP', 'cp1500-&hp100-'],
  ['age', 'Caught in the last 7 days', 'age0-6'],
  ['regions', 'Regions', 'kanto,johto,hoenn,sinnoh,unova,kalos'],
  ['forms', 'Regional forms', 'alola,galar,hisui,paldea'],
  ['sample', 'A full string, shaped like IV Sieve\'s', SAMPLE],
  ...words.map((w): [string, string, string] => [`w-${w}`, `Just "${w.replace(/^@/, '')}"`, w]),
  ['w-cp', 'Just CP', 'cp1500-'],
  ['w-hp', 'Just HP', 'hp100-'],
  ['w-attack', 'Just the attack bar', '0-1attack'],
  ['w-defense', 'Just the defense bar', '4defense'],
  ['w-hpbar', 'Just the HP bar', '2-3hp'],
  ['u-cp', 'Just CP, in capitals', 'CP1500-'],
  ['u-hp', 'Just HP, in capitals', 'HP100-'],
  ['u-hpbar', 'Just the HP bar, in capitals', '2-3HP'],
];
const FIRST_DETAIL = 9; // rows after this are per-word, to narrow down a mismatch

const KEY = 'ivsieve-langcheck';
type Store = { en: Record<string, string>; [lang: string]: Record<string, string> };
const load = (): Store => { try { return { en: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { en: {} }; } };
let store = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode */ } };

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const sel = $<HTMLSelectElement>('#lang');
const codes = Object.keys(LANGUAGES).filter((c) => c !== 'english');
sel.innerHTML = codes.map((c) => `<option value="${c}"${LANGUAGES[c].blocked ? ' disabled' : ''}>${esc(LANGUAGES[c].name)}${LANGUAGES[c].blocked ? ' (not available yet)' : ''}</option>`).join('');
const asked = new URLSearchParams(location.search).get('lang') ?? '';
sel.value = codes.includes(asked) && !LANGUAGES[asked].blocked ? asked : 'spanish'; // only a known language; anything else falls back
$('#built').textContent = `Words taken from the game's text files on ${TERMS_BUILT}. Thai and Hindi aren't available: the game stores their text in its own font encoding, not in letters that can be typed.`;

function status(id: string, lang: string): string {
  const a = store.en[id], b = store[lang]?.[id];
  if (!a || !b) return '';
  if (a !== b) return '✗';
  return +a === 0 ? '– none to compare' : '✓'; // an unknown word finds nothing too, so two zeros prove nothing
}

function row([id, label, text]: [string, string, string], lang: string): string {
  let tr: string;
  const upper = text !== text.toLowerCase();
  try { tr = translate(text.toLowerCase(), lang); if (upper) tr = tr.toUpperCase(); } catch (e) { tr = `(${(e as Error).message})`; }
  const box = (who: string, v: string | undefined) => `<input inputmode="numeric" pattern="[0-9]*" data-count="${who}|${id}" value="${esc(v ?? '')}" aria-label="${esc(label)}: count in ${who === 'en' ? 'English' : LANGUAGES[lang].name}">`;
  return `<section class="lc-row" data-row="${id}"><h3>${esc(label)} <span class="lc-status" data-status="${id}">${status(id, lang)}</span></h3>
    <div class="lc-pair"><div><p class="meta">English</p><code translate="no">${esc(text)}</code><p><button type="button" class="copy" data-copy="${esc(text)}">Copy</button> ${box('en', store.en[id])}</p></div>
    <div><p class="meta">${esc(LANGUAGES[lang].name)}</p><code translate="no">${esc(tr)}</code><p><button type="button" class="copy" data-copy="${esc(tr)}">Copy</button> ${box(lang, store[lang]?.[id])}</p></div></div></section>`;
}

function render() {
  const lang = sel.value;
  const l = LANGUAGES[lang];
  const notes = [...l.notes, ...(l.fromRegionName?.length ? [`Region words ${l.fromRegionName.join(', ')} come from the region names, since the game has no search key for them.`] : [])];
  $('#notes').innerHTML = notes.length ? `<p class="meta">Worth a closer look in ${esc(l.name)}:</p><ul class="tight">${notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  $('#rows').innerHTML = ROWS.slice(0, FIRST_DETAIL).map((r) => row(r, lang)).join('')
    + `<details><summary>One word at a time (to find which word is wrong)</summary>${ROWS.slice(FIRST_DETAIL).map((r) => row(r, lang)).join('')}</details>`;
}

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (!el.dataset.count) return;
  const [who, id] = el.dataset.count.split('|');
  (store[who] ??= {})[id] = el.value.replace(/\D/g, '');
  save();
  $(`[data-status="${CSS.escape(id)}"]`).textContent = status(id, sel.value);
});
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.copy !== undefined) copy(b.dataset.copy, b, 'Copied ✓');
  if (b.id === 'clear') { delete store[sel.value]; save(); render(); }
  if (b.id === 'copy-results') {
    const lines = Object.keys(store).filter((k) => k !== 'en').flatMap((lang) => {
      const done = ROWS.filter(([id]) => status(id, lang));
      if (!done.length) return [];
      return [`${LANGUAGES[lang]?.name ?? lang}:`, ...done.map(([id, label]) => `  ${status(id, lang)} ${label}: English ${store.en[id]}, ${store[lang][id]}`)];
    });
    copy([`IV Sieve language check (words from ${TERMS_BUILT})`, ...lines].join('\n'), b, 'Results copied ✓');
  }
});
sel.addEventListener('change', () => { history.replaceState(null, '', `?lang=${sel.value}`); render(); });

function copy(text: string, b: HTMLButtonElement, done: string) {
  const label = b.textContent;
  const ok = () => { b.textContent = done; setTimeout(() => (b.textContent = label), 1500); };
  const legacy = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch { /* select by hand */ } ta.remove(); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, legacy); else legacy();
}

render();
startAnalytics();
