/**
 * Is what the page says about its strings true of them? The strings have checks of their own; this is for the sentences beside them, where
 * most mistakes of December 2026 were (#62, #64, #68). It draws the page's own words for a random setup, and judges them by what the strings
 * select: by second-opinion.ts, or for the few things it doesn't know by the keeper check. Used by advice.test.ts (a few setups) and by the sweep (many).
 *
 * "Isn't protected" where the strings happen to leave those IVs alone is not a mistake here: the page can't promise that they will.
 */
import { dexInfo, displayName, familyDex, PICKABLE, storageForm, type SpeciesRow } from '../../src/data';
import { keeperCheck } from '../../src/engine/verify';
import { famText } from '../../src/app/cardNotes';
import { prose, spreadsFor } from '../../src/app/cardText';
import { eventOnly, otherBranches } from '../../src/app/evolve';
import { translatePiece, wordsFor } from '../../src/app/i18n';
import { lowerFirst } from '../../src/app/linkSafety';
import { optimize } from '../../src/app/optimize';
import { byId, clashingSetups, hasMega, plan } from '../../src/app/plan';
import { show } from '../../src/app/results';
import { setState, setStore } from '../../src/app/session';
import { ageTerm, BUILT, clampLen, example, FRESH_LEVELS, GUARD_LABELS, guardsFor, OPTIONAL_GUARDS, ownTerms, rule, setShadows, shadowsOf, TRADED, type League, type Rule, type State, type Target } from '../../src/app/state';
import { inputKey, newJob, setJobKey, setLastInput } from '../../src/app/strings';
import { unprotected, wronglySelected, type Card } from './second-opinion';
import { randomTools } from './random';

const ENGLISH = wordsFor('english');
const NAMED: [name: string, league: League][] = [['Little', 'little'], ['Great', 'great'], ['Ultra', 'ultra'], ['Master', 'master']];
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const plain = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return clean(d.textContent!); };
const terse = (st: State) => JSON.stringify([st.targets.map((t) => [t.species, ...(t.family ? [] : ['alone']), ...t.rules.map((r) => `${r.league} ${r.mode === 'stats' ? `attack ${r.atkMin}+` : `top ${r.topN}`} ${r.rankBy} ${r.maxLevel}${r.bestBuddy ? '+1' : ''}${r.topAtkMin && ` attack ${r.topAtkMin}+`}`)]),
  { off: st.guardsOff, on: st.guardsOn, typed: st.extraGuards, hundo: st.keepHundo, functional: st.keepFunctional, nundo: st.keepNundo, days: st.catchDays, fresh: st.fresh }]);
/** A card as second-opinion.ts takes it. */
const cardOf = (species: string, family: boolean, rules: readonly Rule[]): Card => ({ species, family, spreads: rules.map((r) => ({
  league: r.league, topN: Number(r.topN), bulk: r.rankBy === 'bulk', maxLevel: r.maxLevel, bestBuddy: r.bestBuddy, ...(Number(r.topAtkMin) ? { topAtk: Number(r.topAtkMin) } : {}),
  ...(r.mode === 'stats' ? { limits: { atk: [Number(r.atkMin)] as [number] } } : {}) })) });

/** Strings for these settings, on the page (boot it first) with everything said beside them; null if there are none. */
function draw(st: State, others: { id: string; name: string; state: State }[] = []): { pieces: ReturnType<typeof built>['result']['pieces']; texts: string[] } | null {
  setState(st);
  setStore(others.length ? { v: 1, current: 'here', setups: [{ id: 'here', name: 'Here', state: st }, ...others] } : null);
  const { entries } = plan(st);
  if (!entries.length) return null;
  const input = { entries, guards: guardsFor(st), own: ownTerms(st), extraTerms: st.catchDays ? [ageTerm(st.catchDays)!] : [], maxLen: clampLen(st.maxLen), keeperLevels: st.catchDays && st.fresh ? FRESH_LEVELS : undefined, prefer: st.prefer, words: ENGLISH };
  const outcome = built(input);
  if (!outcome?.check.ok || !outcome.result.pieces.length) return null;
  setJobKey(inputKey());
  setLastInput({ input, total: 1, warnings: [], breakdown: [] });
  show({ id: newJob(), outcome });
  if (!document.querySelector('#p-0')) return null; // every form left to sort is protected: the page says so instead
  return { pieces: outcome.result.pieces, texts: [...document.querySelectorAll('.piece > code[id]')].map((c) => c.textContent!) };
}
/** One way of building is enough: what is said doesn't depend on which one won. */
const built = (input: Parameters<typeof optimize>[0]) => optimize(input, [{ useStars: true, perDex: false, pack: 1 }])!;

/** Leaves out what second-opinion.ts reports beside keepers of a card: what no card given to it sorts, and 0/0/0 and 15/15/15, which it always counts as kept. */
const anIv = (w: string) => !/nothing here sorts| (0\/0\/0|15\/15\/15) /.test(w);

const branching = PICKABLE.filter((s) => otherBranches(storageForm(s)).length);
const eventForms = PICKABLE.filter((s) => !s.mega && eventOnly(s));
function randomSetups(seed: number) {
  const { rand, pick } = randomTools(seed);
  const spread = (): Rule => ({ ...rule(pick(NAMED)[1]), maxLevel: pick([40, 50] as const), bestBuddy: rand() < 0.5, topN: pick(['1', '10', '50', '100', '100', '300']), rankBy: rand() < 0.85 ? 'product' : 'bulk',
    ...(rand() < 0.12 ? { topAtkMin: pick(['100', '115', '130']) } : {}) });
  const card = (s: SpeciesRow): Target => ({ species: s.id, family: rand() < 0.92, rules: Array.from({ length: rand() < 0.35 ? 2 : 1 }, spread) });
  /** Between one and three cards of the family of this one. */
  const family = (a: SpeciesRow): State => {
    const near = PICKABLE.filter((x) => familyDex(a).includes(x.dex)), st = example();
    st.targets = [card(rand() < 0.5 ? a : pick(near)), ...(rand() < 0.4 ? [card(pick(near))] : []), ...(rand() < 0.1 ? [card(pick(near))] : [])];
    return Object.assign(st, { keepHundo: rand() < 0.7, keepFunctional: rand() < 0.4, keepNundo: rand() < 0.5 });
  };
  return { rand, pick, family };
}

/** What is said of the other evolutions of what is sorted, beside the strings and on the cards: that their best are kept, or that they aren't. */
export function aboutEvolutions(seed: number, count: number): string[] {
  const { rand, pick, family } = randomSetups(seed), wrong: string[] = [];
  for (let n = 0; n < count;) {
    const st = family(pick(branching));
    if (rand() < 0.15) Object.assign(st.targets[0].rules[0], { mode: 'stats', atkMin: pick(['90', '110', '130']) });
    const strings = draw(st);
    if (!strings) continue;
    n++;
    const said = new Map<string, 'kept' | 'not'>();
    for (const b of document.querySelectorAll<HTMLElement>('#result p [data-evo-add]')) for (const id of b.dataset.evoAdd!.split('|')[1].split(',')) said.set(id, b.closest('.same-best') ? 'kept' : 'not');
    const here = new Set(st.targets.map((t) => storageForm(byId.get(t.species)!).id));
    st.targets.forEach((t, i) => {
      if (!t.family) return;
      const onCard = /Its best IVs for ([^.]*?) are among those kept here/.exec(plain(famText(i)))?.[1] ?? '';
      for (const x of otherBranches(storageForm(byId.get(t.species)!))) {
        if (here.has(x.id) || eventOnly(x)) continue; // those have a sentence of their own
        // Its own best: as many as asked for here, or 100 where this card has limits, which are for this species' stats.
        const rules = spreadsFor(x, t.rules).rules.map((r): Rule => (r.mode === 'stats' ? { ...r, mode: 'top', topN: '100', rankBy: 'product' } : r));
        const taken = wronglySelected(strings.texts, [cardOf(x.id, true, rules)]).wrong.filter(anIv);
        if (!said.has(x.id)) wrong.push(`nothing is said of ${x.id}${taken.length ? `, and the strings select ${taken[0]}` : ''}: ${terse(st)}`);
        if (said.get(x.id) === 'kept' && taken.length) wrong.push(`the results say the best for ${x.id} are kept, but the strings select ${taken[0]}: ${terse(st)}`);
        if (onCard.split(/, | or /).includes(prose(x)) && taken.length) wrong.push(`the card says the best for ${x.id} are kept, but the strings select ${taken[0]}: ${terse(st)}`);
      }
    });
  }
  return wrong;
}

/** The warning about another setup: there whenever the strings select one of its keepers, and gone once its advice is followed to the letter. */
export function aboutOtherSetups(seed: number, count: number): string[] {
  const { rand, pick, family } = randomSetups(seed), wrong: string[] = [];
  const setup = (a: SpeciesRow) => { const st = family(a); if (rand() < 0.15) setShadows(st, pick(['both', 'only'] as const)); return st; };
  /** The warning, if it is there; undefined if there are no strings. A missing one is a mistake. */
  const look = (here: State, there: State, when: string): string | null | undefined => {
    const strings = draw(here, [{ id: 'there', name: 'There', state: there }]);
    if (!strings) return undefined;
    const said = document.querySelector('#clash')?.textContent ?? null, a = shadowsOf(here), b = shadowsOf(there);
    const apart = (a === 'only' && b === 'none') || (a === 'none' && b === 'only'); // one sorts only Shadow ones, the other all the rest
    const taken = said || apart ? [] : [
      ...wronglySelected(strings.texts, there.targets.map((t) => cardOf(t.species, t.family, t.rules))).wrong.filter(anIv),
      // What becomes one of theirs during some events only, which second-opinion.ts knows nothing of (Pikachu, for Alolan Raichu).
      ...keeperCheck(plan(there).entries.flatMap((e) => (e.also ? [{ ...e, ...e.also, also: undefined }] : [])), strings.pieces, dexInfo).failures.filter((f) => !f.includes('excluded')),
    ];
    if (taken.length) wrong.push(`no warning${when}, but the strings select a keeper of the other setup (${taken[0]}): ${terse(here)} beside ${terse(there)}`);
    return said;
  };
  for (let n = 0; n < count;) {
    const event = n % 4 === 0; // what evolves only during events is rare, and its warning was once missing (#64)
    const a = pick(event ? eventForms : rand() < 0.5 ? branching : PICKABLE), here = setup(a), there = setup(a);
    if (event) there.targets = [{ ...there.targets[0], species: a.id }]; // alone: beside its original form there, that one's warning would hide a missing one
    const said = look(here, there, '');
    if (said === undefined) continue;
    n++;
    if (!said) continue;
    const how = clean(said).split('To protect them too, ')[1], before = clashingSetups(here, [{ name: 'There', state: there }])[0].clashes;
    if (!how) { wrong.push(`a warning that doesn't say what to do: ${terse(here)} beside ${terse(there)}`); continue; }
    const after = follow(here, there, how, before.map((c) => c.species));
    const left = clashingSetups(after, [{ name: 'There', state: there }]).flatMap((x) => x.clashes);
    // Adding a species can bring in others, with a warning of their own. What was warned about must be settled.
    const same = left.filter((c) => before.some((b) => b.species === c.species && (b.leagues.some((l) => c.leagues.includes(l)) || b.keeps.some((k) => c.keeps.includes(k)))));
    if (same.length) wrong.push(`“${how}” is not enough for ${same[0].species.id}: ${terse(here)} beside ${terse(there)}`);
    look(after, there, ' once the advice was followed');
  }
  return wrong;
}
/** Does what the warning says, going by its words alone: which species, for which leagues, and what to turn on. */
function follow(here: State, there: State, how: string, warned: SpeciesRow[]): State {
  const out = structuredClone(here), [cards, keeps = ''] = how.split(/(?:^|, and )turn on /);
  if (/\bHundos/.test(keeps)) out.keepHundo = true;
  if (/unctional hundos/.test(keeps)) out.keepFunctional = true;
  if (/Nundos/.test(keeps)) out.keepNundo = true;
  const shared = /to this setup for (.*?), with/.exec(cards)?.[1];
  for (const s of new Set(warned)) {
    const name = displayName(s), at = cards.search(new RegExp(`${name.replace(/[()]/g, '\\$&')}(?! \\(Mega)`)); // "Gardevoir", not "Gardevoir (Mega)"
    if (at < 0 && !cards.includes('those species')) continue;
    const own = at < 0 ? undefined : /^ \(([^()]*)\)/.exec(cards.slice(at + name.length))?.[1], leagues = cards.startsWith('add') && !cards.includes('those species') ? own ?? shared ?? '' : null; // null: all of them
    for (const t of there.targets.filter((x) => x.species === s.id)) {
      const rules = t.rules.filter((r) => leagues === null || NAMED.some(([l, id]) => id === r.league && leagues.includes(l)));
      if (rules.length) out.targets.push({ ...t, rules: structuredClone(rules) });
    }
  }
  return out;
}

type Seen = Parameters<Parameters<typeof unprotected>[2][string]>[0];
const word = (w: string) => (m: Seen) => ({ words: new Set([...m.words, w]) });
/** A Pokémon that each protection is for, by the term that switches it. */
const MARKS: Record<string, (m: Seen) => Partial<Seen>> = {
  ...Object.fromEntries(['shiny', 'lucky', 'shadow', 'purified', '@special', 'adventureeffect', 'favorite', 'costume', 'xxl', 'xxs', 'dynamax', 'gigantamax', 'hypertraining', 'candyxl'].map((w) => [`!${w}`, word(w)])),
  '!#': word('#pvp'), '!background&!specialbackground&!locationbackground': word('background'), '@3move': word('@3fire'), buddy0: () => ({ other: { buddy: 1 } }),
  mega0: (m) => ({ mega: m.mega && m.mega.map(() => 1), dex: m.mega ? m.dex : 0 }), [TRADED]: word('traded'), [BUILT]: () => ({ cp: 1460 }),
};
const LABELS = [...GUARD_LABELS, ...OPTIONAL_GUARDS].map(([term, l]) => ({ term, label: lowerFirst(l.replace(/ \(.*\)$/, '')) }));
/** Protections without a Pokémon to try them on here: a new one needs a line in MARKS. */
export const untried = () => LABELS.filter((l) => !MARKS[l.term]).map((l) => l.term);

/** What is said to stay and not to, whatever is switched on, off or typed by hand; and that no mark is suggested that wouldn't keep a Pokémon. */
export function aboutWhatStays(seed: number, count: number): string[] {
  const { rand, pick } = randomTools(seed), wrong: string[] = [];
  for (let n = 0; n < count;) {
    const st: State = { ...example(), targets: [{ species: pick(['medicham', 'gallade', 'umbreon', 'azumarill']), family: true, rules: [rule(pick(NAMED.slice(1))[1])] }],
      keepHundo: rand() < 0.5, keepFunctional: rand() < 0.5, keepNundo: rand() < 0.5, catchDays: pick([0, 0, 3]), fresh: rand() < 0.5 };
    const share = pick([0, 0.15, 0.5, 1]); // of the protections, switched off
    st.guardsOff = GUARD_LABELS.map(([t]) => t).filter((t) => t !== '!shadow' && rand() < share);
    st.guardsOn = OPTIONAL_GUARDS.map(([t]) => t).filter(() => rand() < 0.3);
    if (rand() < 0.2) setShadows(st, 'both');
    st.extraGuards = pick(['', '', '!traded', '!shiny', '!favorite', '!#', '!costume&!xxs', '!background']);
    const strings = draw(st);
    if (!strings) continue;
    n++;
    const card = cardOf(st.targets[0].species, true, st.targets[0].rules), taken = new Set(unprotected(strings.texts, [card], MARKS).map((x) => x.replace(/^\w+: /, '')));
    const [stays, not] = [...document.querySelectorAll('.keeps ul')].map((ul) => [...ul.children].map((li) => clean(li.textContent!)));
    const listed = (lines: string[], start: RegExp) => lines.map((l) => start.exec(l)?.[1]).find((x) => x !== undefined)?.split(/, | and /).map((x) => lowerFirst(x.replace(/ \(.*\)$/, ''))) ?? [];
    const kept = listed(stays, /^Protected: (.*?)\. The percentage/), off = listed(not, /What to keep: (.*)\.$/), typed = st.extraGuards.split('&');
    const say = (what: string) => wrong.push(`${what}: ${terse(st)}`);
    for (const { term, label } of LABELS) {
      if (term === 'mega0' && !hasMega(st)) continue;
      const on = !taken.has(term), says = { kept: kept.includes(label), off: off.includes(label) };
      if (says.kept && !on) say(`“${label}” is said to stay, but the strings select it`);
      if (says.off && on) say(`“${label}” is said not to be protected, but the strings leave it out`);
      if (!on && !says.off && term !== '!shadow') say(`the strings select “${label}”, which isn't in the list of what isn't protected`); // Shadow is chosen, and said, with the catches
      if (on && !says.kept && !typed.includes(term.split('&')[0])) say(`“${label}” stays, but isn't in the list`);
    }
    const byIvs = listed(stays, /^((?:hundos|functional hundos|nundos)\b.*)$/i);
    for (const [k, l] of [['keepHundo', 'hundos'], ['keepFunctional', 'functional hundos'], ['keepNundo', 'nundos']] as const) {
      if (byIvs.includes(l) !== st[k]) say(`${l}: said to stay is ${!st[k]}, set to ${st[k]}`);
      if (off.includes(l) === st[k]) say(`${l}: said not to be protected is ${st[k]}, set to ${st[k]}`);
    }
    const text = clean(document.querySelector('#result')!.textContent!).replace(/turn on Favorited[^.:]*|\(favorite it when it finishes\)/gi, ''); // the second is part of a label
    if (taken.has('!favorite') && /skip favorites|favorite (it|them|the ones)|favorite real/i.test(text)) say('a favorite is suggested, but the strings select favorites');
    if (taken.has('!#') && /skip tagged|tag it before|tag real|tag them,|a tag, or/i.test(text)) say('a tag is suggested, but the strings select tagged Pokémon');
  }
  return wrong;
}

/** Whatever a sentence calls the one that "can also become" others must be able to, for every species. By the data alone: who comes from whom. */
export function aboutNames(): string[] {
  const wrong: string[] = [];
  const before = (s: SpeciesRow): number[] => { const p = PICKABLE.find((x) => x.dex === s.from); return s.from ? [s.from, ...(p ? before(p) : [])] : []; };
  const base = (s: SpeciesRow) => displayName(s).replace(/ \(.*\)$/, '');
  for (const s of branching) {
    const st = { ...example(), targets: [{ species: s.id, family: true, rules: [rule('great')] }] };
    const others = otherBranches(storageForm(s)).filter((x) => !eventOnly(x)); // the data files don't say what an event allows
    if (!others.length || !draw(st)) continue;
    const pre = [/(?:^|[.:] )([^.:]*?) can also become /.exec(plain(famText(0)))?.[1], ...[...document.querySelectorAll('#result p')].map((p) => /^([^.]*?)'s best for/.exec(p.textContent!)?.[1])];
    for (const name of pre) if (name && !others.every((x) => before(x).some((d) => PICKABLE.some((p) => p.dex === d && name.startsWith(base(p)))))) wrong.push(`${s.id}: “${name}” can't become all of ${others.map((x) => x.id).join(', ')}`);
  }
  return wrong;
}
