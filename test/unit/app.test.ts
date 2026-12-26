import { describe, expect, it } from 'vitest';
import {
  ANDROID_SAFE, EXAMPLE, SCHEMA, MAX_DAYS, ageTerm, spreadName, FRESH_LEVELS, GUARD_LABELS, MAX_LEN, MIN_LEN, clampLen, decodeState, encodeState, example, extraTerms, guardsFor, migrate, rule,
} from '../../src/app/state';
import { byId, byName, findSpecies, ivReport, nameKey, plan, rangeHint, ruleKeepers, searchSpecies, settingProblems, keeperBreakdown, levelCapFor, specOf } from '../../src/app/plan';
import { attempt, better, canary, configsFor, optimize, type OptimizeInput, type Outcome } from '../../src/app/optimize';
import { run } from '../../src/app/worker';
import { compile, DEFAULT_GUARDS, type Entry } from '../../src/engine';
import { get, mon } from '../helpers';

describe('state', () => {
  it('round-trips through a share link, including non-ASCII text', () => {
    const st = example();
    st.extraGuards = '!#pvp&!traded';
    st.targets[0].species = 'flabébé';
    const enc = encodeState(st);
    expect(enc).toMatch(new RegExp(`^${SCHEMA}\\.[A-Za-z0-9_-]+$`));
    expect(decodeState(enc)).toEqual(st);
  });
  it('fills in defaults and drops the old stars option', () => {
    const st = migrate({ stars: true, maxLen: 4500 });
    expect(st).not.toHaveProperty('stars');
    expect(st.targets).toEqual(EXAMPLE.targets);
    expect(st.maxLen).toBe(4500);
  });
  it('converts the old one-league target shape', () => {
    const st = migrate({ targets: [{ species: 'medicham', family: false, league: 'great', maxLevel: 50, defMin: '139' }] });
    expect(st.targets[0]).toMatchObject({ species: 'medicham', family: false });
    expect(st.targets[0].rules[0]).toMatchObject({ league: 'great', mode: 'stats', defMin: '139', topN: '100' });
  });
  it('survives junk input', () => {
    for (const junk of [null, 5, 'x', { targets: 'x' }, { targets: [] }, { targets: [null] }, { guardsOff: 'x', extraGuards: 3 }]) {
      const st = migrate(junk);
      expect(st.targets.length).toBeGreaterThan(0);
      expect(Array.isArray(st.guardsOff)).toBe(true);
      expect(typeof st.extraGuards).toBe('string');
    }
  });
  it('turns off fresh-catch mode without the 24-hour filter', () => {
    expect(migrate({ catchDays: 0, fresh: true }).fresh).toBe(false);
    expect(migrate({ catchDays: 3, fresh: true }).fresh).toBe(true);
  });
  it('converts the old 24-hour checkbox and clamps the number of days', () => {
    expect(migrate({ age0: true }).catchDays).toBe(1);
    expect(migrate({ age0: true })).not.toHaveProperty('age0');
    expect(migrate({ age0: false }).catchDays).toBe(0);
    expect(migrate({ age0: true, catchDays: 5 }).catchDays).toBe(5);
    expect(migrate({ catchDays: -2 }).catchDays).toBe(0);
    expect(migrate({ catchDays: 'x' }).catchDays).toBe(0);
    expect(migrate({ catchDays: 7.9 }).catchDays).toBe(7);
    expect(migrate({ catchDays: 1e9 }).catchDays).toBe(MAX_DAYS);
  });
  it('writes the age term for the last N days', () => {
    expect(ageTerm(0)).toBeNull();
    expect(ageTerm(1)).toBe('age0');
    expect(ageTerm(7)).toBe('age0-6');
    expect(compile('age0-6')(mon([0, 0, 0], { ageDays: 6 }))).toBe(true);
    expect(compile('age0-6')(mon([0, 0, 0], { ageDays: 7 }))).toBe(false);
  });
  it('clamps the paste length', () => {
    expect(clampLen(10)).toBe(MIN_LEN);
    expect(clampLen(1e9)).toBe(MAX_LEN);
    expect(clampLen(NaN)).toBe(ANDROID_SAFE);
    expect(clampLen(-5)).toBe(ANDROID_SAFE);
    expect(clampLen(7500.7)).toBe(7500);
  });
  it('builds guard terms from toggles and typed terms', () => {
    const st = example();
    expect(guardsFor(st)).toEqual(GUARD_LABELS.map(([t]) => t));
    st.guardsOff = ['!shiny'];
    st.extraGuards = ' !#pvp & !traded|!buddy &';
    const g = guardsFor(st);
    expect(g).not.toContain('!shiny');
    expect(g).toHaveLength(GUARD_LABELS.length - 1);
    expect(extraTerms(st.extraGuards)).toEqual(['!#pvp', '!traded', '!buddy']); // the player's own come apart: nothing relies on them
  });
  it('has no legendary or mythical toggles (a species always is or never is one)', () => {
    const terms = GUARD_LABELS.map(([t]) => t);
    expect(terms).not.toContain('!legendary');
    expect(terms).not.toContain('!mythical');
    expect(migrate({ guardsOff: ['!legendary', '!mythical', '!shiny'] }).guardsOff).toEqual(['!shiny']);
  });
  it('labels every default guard', () => {
    expect(GUARD_LABELS.flatMap(([t]) => t.split('&')).sort()).toEqual([...DEFAULT_GUARDS].sort());
  });
  it('lists whole levels 1 to 35 for fresh catches, and up to 45 for a possible Mighty Pokémon', () => {
    expect(FRESH_LEVELS.slice(0, 34)).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    expect(FRESH_LEVELS.slice(34)).toEqual(Array.from({ length: 24 }, (_, i) => 34.5 + i / 2)); // 34.5 to 46, halves too
    expect(FRESH_LEVELS.every((l, i, a) => !i || l > a[i - 1])).toBe(true); // ascending, as the safety check needs
  });
});

describe('plan', () => {
  it('finds species from loosely typed names', () => {
    const cases: [string, string | undefined][] = [
      ['Azumarill', 'Azumarill'], [' azumarill ', 'Azumarill'], ['galarian stunfisk', 'Stunfisk (Galarian)'],
      ['Stunfisk Galar', 'Stunfisk (Galarian)'], ['farfetchd', "Farfetch'd"], ['nidoran f', 'Nidoran Female'],
      ['Nidoran♂', 'Nidoran Male'], ['MR MIME', 'Mr. Mime'], ['xyz', undefined], ['', undefined],
    ];
    for (const [typed, want] of cases) expect(findSpecies(typed)?.name, typed).toBe(want);
    expect(nameKey('Stunfisk (Galarian)')).toBe(nameKey('galarian stunfisk'));
  });
  it('breaks the keeper total into reasons, counting each IV once (Galarian Corsola, best buddy)', () => {
    const st = { ...example(), targets: [{ species: findSpecies('galarian corsola')!.id, family: true, rules: [{ ...rule('great'), bestBuddy: true }] }] };
    const tp = plan(st).targets[0]!;
    const parts = keeperBreakdown(tp);
    expect(parts.reduce((a, p) => a + p.count, 0)).toBe(tp.keepers.length);
    expect(parts[0]).toEqual({ reason: 'Great top 100', count: 100, top: 100 });
    const bb = parts.find((p) => p.reason.includes('best buddy (up to level 51)'))!;
    expect(bb.count).toBeGreaterThan(0);
    // The extras really are outside the regular top 100 and inside the level-51 one.
    const regular = new Set(ruleKeepers(tp.species, { ...rule('great'), bestBuddy: false }).map((iv) => iv.join('/')));
    const extras = [...tp.why].filter(([, tags]) => tags[0] === bb.reason).map(([k]) => k);
    expect(extras).toHaveLength(bb.count);
    for (const k of extras) expect(regular.has(k)).toBe(false);
  });
  it('offers Megas as targets, ranked by Mega stats but sorting the stored form at any CP', () => {
    expect(searchSpecies('mega medi').map((s) => s.name)[0]).toBe('Medicham (Mega)');
    const mega = findSpecies('Medicham (Mega)')!;
    expect(mega.mega).toBe('medicham');
    const st = { ...example(), keepHundo: false, keepFunctional: false, keepNundo: false, targets: [{ species: mega.id, family: true, rules: [rule('great')] }] };
    const { entries, targets } = plan(st);
    expect(entries[0].scope).toEqual([307, 308]);
    expect(entries[0].levelCaps).toBeUndefined(); // the game scales a Mega down, so no level is past the cap
    const regular = ruleKeepers(byId.get('medicham')!, rule('great')).map((k) => k.join(','));
    expect(targets[0]!.keepers.map((k) => k.join(',')).sort()).not.toEqual(regular.sort()); // different stats, different ranking
  });
  it('caps each keeper at the last level under its league cap, except Master League and collector keeps', () => {
    const azu = byId.get('azumarill')!;
    const iv = [0, 15, 15] as [number, number, number];
    const capL = levelCapFor(azu, rule('great'), iv);
    expect(capL).toBeGreaterThan(30);
    expect(levelCapFor(azu, rule('master'), iv)).toBe(Infinity);
    const { entries } = plan({ ...example(), targets: [{ species: 'azumarill', family: true, rules: [rule('great'), rule('ultra')] }] });
    const caps = entries[0].levelCaps!;
    expect(caps['15,15,15']).toBeUndefined(); // hundo: kept at every level
    // each keeper is protected up to the highest cap among the leagues it is a keeper for
    const gl = new Set(ruleKeepers(azu, rule('great')).map((k) => k.join(',')));
    const ul = new Set(ruleKeepers(azu, rule('ultra')).map((k) => k.join(',')));
    let checked = 0;
    for (const [k, c] of Object.entries(caps)) {
      const ivk = k.split(',').map(Number) as [number, number, number];
      const want = Math.max(gl.has(k) ? levelCapFor(azu, rule('great'), ivk) : -Infinity, ul.has(k) ? levelCapFor(azu, rule('ultra'), ivk) : -Infinity);
      if (Number.isFinite(want)) { expect(c, k).toBe(want); checked++; }
    }
    expect(checked).toBeGreaterThan(150);
  });
  it('finds species by id and by name', () => {
    expect(byId.get('azumarill')?.dex).toBe(184);
    expect(byName.get('azumarill')?.id).toBe('azumarill');
  });
  it('turns the example into one family entry with collector keeps', () => {
    const { entries, targets, warnings } = plan(example());
    expect(entries).toHaveLength(1);
    expect(entries[0].scope).toEqual([183, 184, 298]);
    const keys = new Set(entries[0].keepers.map((k) => k.join('/')));
    expect(keys.has('15/15/15')).toBe(true);
    expect(keys.has('0/0/0')).toBe(true);
    expect(targets[0]!.why.get('15/15/15')).toContain('Hundo');
    expect(warnings).toEqual([]);
  });
  it('skips targets without a species', () => {
    const st = example();
    st.targets.push({ species: '', family: true, rules: [rule()] });
    const p = plan(st);
    expect(p.entries).toHaveLength(1);
    expect(p.targets[1]).toBeNull();
  });
  it('warns about empty or all-inclusive rules', () => {
    const st = example();
    st.keepHundo = st.keepFunctional = st.keepNundo = false;
    st.targets[0].rules = [{ ...rule(), mode: 'stats' }];
    expect(plan(st).warnings.join()).toMatch(/every IV combination qualifies \(no stat limits/);
    // nothing to keep is a field to fix, not a warning beside strings that select the whole species
    st.targets[0].rules = [{ ...rule(), mode: 'stats', defMin: '9999' }];
    expect(settingProblems(st).map((x) => x.message)).toEqual(['No Azumarill can meet this, so nothing would be kept.']);
  });
  it('keeps what other inseparable forms would keep', () => {
    const forms = [...byId.values()].filter((s) => s.dex === 386);
    if (forms.length < 2) return;
    const st = example();
    st.targets = [{ species: forms[0].id, family: false, rules: [rule('great')] }];
    const p = plan(st);
    expect(p.warnings.join()).not.toMatch(/can't tell it apart/); // explained under the species box instead
    const own = ruleKeepers(forms[0], rule('great')).length;
    expect(p.entries[0].keepers.length).toBeGreaterThan(own);
  });
  it('builds keeper specs from text fields', () => {
    const r = { ...rule('ultra'), mode: 'stats' as const, atkMin: '', atkMax: '120', defMin: '150.5', hpMin: ' ' };
    expect(specOf(r)).toEqual({ cap: 2500, maxLevel: 50, bestBuddy: true, atk: { min: undefined, max: 120 }, def: { min: 150.5, max: undefined }, hp: undefined, product: undefined });
  });
  it('passes the CP floor to both rule modes and labels it', () => {
    const s = get('azumarill');
    const top = ruleKeepers(s, { ...rule(), cpMin: '1495' });
    expect(top.length).toBeGreaterThanOrEqual(100); // the top 100 of the IVs reaching CP 1495
    expect(specOf({ ...rule(), cpMin: '1490' }).cp).toEqual({ min: 1490, max: undefined });
    const st = example();
    st.targets[0].rules = [{ ...rule(), cpMin: '1495' }];
    const [best] = top;
    expect(plan(st).targets[0]!.why.get(best.join('/'))).toContain('Great top 100, CP 1495+');
  });
  it('names and tags several spreads for the same league', () => {
    const rules = [rule('great'), { ...rule('great'), rankBy: 'bulk' as const, topN: '50' }, rule('ultra')];
    expect(rules.map((_, i) => spreadName(rules, i))).toEqual(['Great #1', 'Great #2', 'Ultra']);
    const st = example();
    st.targets[0].rules = rules;
    const { targets } = plan(st);
    const tags = [...targets[0]!.why.values()].flat();
    expect(tags).toContain('Great #1 top 100');
    expect(tags).toContain('Great #2 top 50 bulk');
    expect(tags).toContain('Ultra top 100');
    st.targets[0].rules = [{ ...rule('great'), mode: 'stats', defMin: '9999' }, { ...rule('great'), mode: 'stats', defMin: '9999' }];
    expect(settingProblems(st).map((x) => x.where)).toEqual(['Azumarill, Great League #1: Defense at least', 'Azumarill, Great League #2: Defense at least']);
  });
  it('treats a bad N as zero', () => {
    expect(ruleKeepers(get('azumarill'), { ...rule(), topN: 'abc' })).toEqual([]);
  });
  it('describes the reachable stat ranges', () => {
    expect(rangeHint(get('azumarill'), rule('great'))).toMatch(/^Possible with levels up to 50: Attack [\d.]+ to [\d.]+, Defense/);
    expect(rangeHint(get('mewtwo'), { ...rule('little') })).toMatch(/Possible|No IV/);
    // Every highest value it names can be typed as the least to keep.
    for (const id of ['azumarill', 'lanturn', 'registeel', 'dragonite']) {
      const r = { ...rule('great'), mode: 'stats' as const, bestBuddy: false }, tops = [...rangeHint(get(id), r).matchAll(/ to ([\d.,]+\d)/g)].slice(-4).map((m) => m[1].replace(/,/g, ''));
      (['atkMin', 'defMin', 'hpMin', 'bulkMin'] as const).forEach((k, i) => expect(ruleKeepers(get(id), { ...r, [k]: tops[i] }).length, `${id} ${k} ${tops[i]}`).toBeGreaterThan(0));
    }
  });
  it('gives the ranges of each form judged by its own stats, and warns when limits leave one with nothing kept', () => {
    const zacian = get('zacian_crowned_sword'), limits = (atkMin: string, atkMax = '') => ({ ...rule('master'), mode: 'stats' as const, bestBuddy: false, atkMin, atkMax });
    expect(rangeHint(zacian, limits(''))).toMatch(/^Zacian \(Crowned Sword\): .*Attack 279\.0 to 291\.6.* Zacian \(Hero\): .*Attack 213\.4 to 226\.0/);
    const st = { ...example(), targets: [{ species: zacian.id, family: true, rules: [limits('291.6')] }] };
    expect(plan(st).warnings.join()).toMatch(/^None of Zacian \(Hero\)'s IVs meet your limits for Master League/);
    st.targets[0].rules.push(limits('226', '226')); // what the warning asks for
    expect(plan(st).warnings).toEqual([]);
    expect(plan(st).entries.map((e) => e.keepers.filter((iv) => iv[0] === 15).length)).toEqual([256, 256]);
    expect(plan({ ...st, targets: [{ species: zacian.id, family: true, rules: [rule('master')] }] }).warnings).toEqual([]);
  });
  it('ranks a single IV under each rule', () => {
    const s = get('azumarill');
    const [best] = ruleKeepers(s, { ...rule(), topN: '1' });
    const [r] = ivReport(s, [rule()], best);
    expect(r).toMatchObject({ league: 'Great', rank: 1, of: 4096 });
    expect(r.cp).toBeLessThanOrEqual(1500);
    const [worst] = ivReport(s, [{ ...rule(), rankBy: 'bulk' }], [15, 0, 0]);
    expect(worst.rank).toBeGreaterThan(1000);
    const none = ivReport(get('mewtwo'), [{ ...rule(), league: 'great' }], [15, 15, 15]);
    expect(none[0].rank).toBeGreaterThan(0);
  });
});

describe('optimizer', () => {
  const entries = (): Entry[] => plan(example()).entries;
  const input = (over: Partial<OptimizeInput> = {}): OptimizeInput => ({ entries: entries(), guards: DEFAULT_GUARDS, extraTerms: [], maxLen: ANDROID_SAFE, ...over });

  it('tries stars on and off, and per-dex groups for families', () => {
    expect(configsFor(entries())).toHaveLength(4);
    expect(configsFor([{ label: 'x', scope: [308], keepers: [] }])).toHaveLength(2);
  });
  it('prefers fewer pastes, then fewer leftovers', () => {
    const o = (pieces: number, left: number) => ({ result: { pieces: Array(pieces).fill({ text: '', note: '' }), warnings: [], refined: false }, check: { ok: true, failures: [], leftoverShare: left }, config: { useStars: true, perDex: false }, tried: 1 }) as Outcome;
    expect(better(o(1, 0.5), o(2, 0.1))).toBe(true);
    expect(better(o(2, 0.1), o(1, 0.5))).toBe(false);
    expect(better(o(1, 0.1), o(1, 0.2))).toBe(true);
    expect(better(o(1, 0.2), o(1, 0.2))).toBe(false);
  });
  it('returns the best safe outcome, no worse than any single strategy', () => {
    const inp = input();
    const best = optimize(inp)!;
    expect(best.check.ok).toBe(true);
    expect(best.tried).toBe(4);
    for (const c of configsFor(inp.entries)) {
      const a = attempt(inp, c);
      expect(better(a, best)).toBe(false);
    }
    for (const p of best.result.pieces) expect(p.text.length).toBeLessThanOrEqual(ANDROID_SAFE);
  });
  it('never counts on what the player typed', () => {
    const best = optimize(input({ own: ['!#pvp'] }), [{ useStars: false, perDex: false }])!;
    expect(best.check.ok).toBe(true);
    expect(best.result.pieces[0].text).toBe(`${best.result.pieces[0].core}&!#pvp`);
  });
  it('a longer limit never leaves more behind', () => {
    const cfg = [{ useStars: true, perDex: true }];
    const short = optimize(input(), cfg)!, long = optimize(input({ maxLen: 20000 }), cfg)!;
    expect(long.check.leftoverShare).toBeLessThanOrEqual(short.check.leftoverShare + 1e-9);
  });
  it('the worker runs a job and a comparison, and reports errors', () => {
    const r = run({ id: 3, input: input(), compareLen: 20000 });
    expect(r.id).toBe(3);
    expect(r.outcome?.check.ok).toBe(true);
    expect(r.compare?.check.ok).toBe(true);
    const bad = run({ id: 4, input: input({ entries: [{ label: 'x', scope: [99999], keepers: [] }] }) });
    expect(bad.outcome).toBeNull();
    expect(bad.error).toMatch(/unknown dex/);
  });
});

describe('paste test string', () => {
  it('is exactly the requested length', () => {
    for (const n of [12, 13, 14, 20, 100, 4999, 5000, 10000, 20000, 20001]) expect(canary(n)).toHaveLength(n);
    for (const n of [30, 4999, 20001]) expect(canary(n).endsWith(',cp99999,hp1-')).toBe(true);
    expect(() => canary(11)).toThrow();
    expect(() => canary(100.5)).toThrow();
  });
  it('matches every Pokemon when whole, and none when cut anywhere', () => {
    const c = canary(600);
    const everyone = [mon([0, 0, 0], { cp: 10, hp: 10 }), mon([15, 15, 15], { cp: 5000, hp: 400 })];
    for (const m of everyone) expect(compile(c)(m)).toBe(true);
    for (let cut = 1; cut < c.length - 2; cut++) {
      const part = c.slice(0, cut);
      let p: ((m: ReturnType<typeof mon>) => boolean) | null = null;
      try { p = compile(part); } catch { continue; } // the game ignores or rejects a half term; either way nothing broad matches
      expect(p(everyone[1]), `cut at ${cut}`).toBe(false);
    }
    // One character short (the likeliest miss when testing right at the limit) leaves "hp1": no Pokemon, not even one with 10 HP.
    for (const m of everyone) expect(compile(c.slice(0, -1))(m)).toBe(false);
  });
});

describe('searchSpecies', () => {
  const names = (q: string) => searchSpecies(q).map((s) => s.name);
  it('puts the start of the name first, then words, then typos', () => {
    expect(names('Medi').slice(0, 2)).toEqual(['Meditite', 'Medicham']);
    expect(names('medichamp')[0]).toBe('Medicham');
    expect(names('azumaril')[0]).toBe('Azumarill');
    expect(names('charzard')[0]).toBe('Charizard');
    expect(names('galar stun')[0]).toBe('Stunfisk (Galarian)');
    expect(names('farfetchd')[0]).toBe("Farfetch'd");
    expect(names('184')).toEqual(['Azumarill']);
  });
  it('caps the list and returns nothing for empty or hopeless input', () => {
    expect(searchSpecies('a')).toHaveLength(8);
    expect(searchSpecies('   ')).toEqual([]);
    expect(searchSpecies('qqqqxz')).toEqual([]);
  });
});
