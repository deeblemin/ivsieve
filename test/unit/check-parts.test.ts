/**
 * The parts the safety check stands on, each on its own. The builder uses most of them too, so a mistake in one can agree with
 * itself and pass the check. Mistakes planted here one at a time (Dec 2026) passed the tests there were: these catch them.
 */
import { describe, expect, it } from 'vitest';
import { blindEntries, compile, keeperCheck, leftover, verify, type Entry, type IV } from '../../src/engine';
import { dexTerms, formKey, formPasses, tellApart, wordHolds, wordsForOthers, type Cell, type Form } from '../../src/engine/forms';
import { basesOf, judge } from '../../src/engine/judge';
import { plain, selectedLevels } from '../../src/engine/levels';
import { ALL_LEVELS } from '../../src/engine/cpm';
import { ALL_IVS, cpOf } from '../../src/engine/stats';
import { SPECIES, dexInfo, rowForms } from '../../src/data';
import { get, mon, prng } from '../helpers';

const piece = (text: string, core?: string) => ({ text, note: '', ...(core === undefined ? {} : { core }) });
const formOf = (id: string) => rowForms(get(id))[0];
const stats = (xs: { atk: number; def: number; hp: number }[]) => xs.map((b) => `${b.atk}/${b.def}/${b.hp}`).sort();
const statsOf = (...ids: string[]) => [...new Set(stats(ids.map((id) => get(id).base)))];

describe('which stats a form could have', () => {
  it('only its own, where the search can tell it apart', () => {
    for (const id of ['persian', 'persian_alolan', 'meowstic', 'meowstic_female', 'indeedee_female', 'gourgeist_super', 'gourgeist_average', 'mewtwo', 'mewtwo_armored', 'rotom', 'rotom_fan', 'wormadam_trash', 'zacian_hero']) {
      expect(stats(basesOf(dexInfo(get(id).dex), formOf(id))), id).toEqual(statsOf(id));
    }
  });
  it('those of every form it can not be told from', () => {
    const all = (dex: number) => statsOf(...SPECIES.filter((s) => s.dex === dex).map((s) => s.id));
    expect(stats(basesOf(dexInfo(386), formOf('deoxys')))).toEqual(all(386));
    // a form that doesn't say its gender, size, costume or types could be any of them
    for (const dex of [876, 711, 150, 479]) expect(stats(basesOf(dexInfo(dex), { region: dexInfo(dex).native })), `#${dex}`).toEqual(all(dex));
    expect(all(711)).toHaveLength(4);
  });
  it('never none: a form without a row of its own counts with the stats of its number', () => {
    expect(basesOf(dexInfo(184), { region: 'galar' })).toEqual([get('azumarill').base]);
  });
  it('for every form there is, the stats of the rows that look like it', () => {
    for (const s of SPECIES) for (const f of rowForms(s)) {
      const like = SPECIES.filter((x) => x.dex === s.dex && rowForms(x).some((g) => formKey(g) === formKey(f)));
      expect(stats(basesOf(dexInfo(s.dex), f)), formKey(f)).toEqual(statsOf(...like.map((x) => x.id)));
    }
  });
});

describe('the Pokémon the check pretends to have', () => {
  const pretend = (id: string, form = formOf(id)) => plain(get(id).dex, dexInfo(get(id).dex), [1, 2, 3], 20, form, get(id).base);
  it('say what their form says', () => {
    expect(pretend('indeedee_female')).toMatchObject({ region: 'galar', gender: 'female', iv: [1, 2, 3], ageDays: 0 });
    expect(pretend('rotom')).toMatchObject({ region: 'sinnoh', types: ['ghost'] });
    expect(pretend('rotom_wash').types).toEqual([]);
    expect([...pretend('gourgeist_super').flags]).toEqual(['xxl']);
    expect([...pretend('gourgeist_average').flags]).toEqual([]); // no size word finds an ordinary size
    expect([...pretend('mewtwo_armored').flags]).toEqual(['costume']);
    expect([...pretend('mewtwo').flags]).toEqual([]);
    for (const k of ['gender', 'types', 'mega', 'level']) expect(pretend('azumarill')).not.toHaveProperty(k);
  });
  it('can Mega Evolve only where that form does, and never have', () => {
    expect(pretend('charizard').mega).toEqual([0, 0]);
    expect(pretend('slowbro').mega).toEqual([0]);
    expect(pretend('slowbro_galarian')).not.toHaveProperty('mega');
    expect(pretend('mewtwo_armored')).not.toHaveProperty('mega');
  });
});

describe('the levels at which strings select an IV', () => {
  const info = dexInfo(184), base = info.base, form: Form = { region: info.native }, iv: IV = [5, 5, 5];
  const at = (texts: string[], f = form) => selectedLevels(texts, 184, info, iv, base, f, ALL_LEVELS);
  it('counts a level if any of the strings selects it there', () => {
    const cp = cpOf(base, iv, 20);
    expect(at([`184&cp${cp}`, '184&cp9000-'])).toContain(20);
    expect(at([`184&cp${cp + 1}-`])).toEqual(ALL_LEVELS.filter((L) => cpOf(base, iv, L) > cp));
  });
  it('counts either gender, unless the form is one', () => {
    for (const g of ['male', 'female']) expect(at([`184&${g}`]), g).toEqual(ALL_LEVELS);
    expect(at(['184&male'], { ...form, gender: 'female' })).toEqual([]);
    expect(at(['184&male'], { ...form, gender: 'male' })).toEqual(ALL_LEVELS);
    expect(at(['184&johto&male'])).toEqual(ALL_LEVELS); // and still knows the region
  });
});

describe('what the check looks at', () => {
  const pikachu: Entry = { label: 'Pikachu', scope: [25], keepers: [[1, 1, 1]] };
  const raichu: Entry = { label: 'Alolan Raichu', scope: [26], formTerms: ['alola'], keepers: [[2, 2, 2]], also: { scope: [172, 25], formTerms: [] } };
  const bad = (es: Entry[], text: string) => keeperCheck(es, [piece(text)], dexInfo).failures;
  it("what can also become a Pokémon on the list keeps that one's keepers too, where it is sorted", () => {
    expect(bad([pikachu, raichu], '25&1attack')).toEqual(expect.arrayContaining([expect.stringMatching(/^Alolan Raichu: .*#25 .*2\/2\/2/)]));
    expect(bad([pikachu, raichu], '25&2-4attack')).toEqual([]);
    expect(bad([raichu], '26&alola&2-4attack')).toEqual([]);
    const female: Entry = { ...raichu, also: { scope: [25], formTerms: ['female'] } };
    expect(bad([pikachu, female], '25&male&0*&1attack').join()).not.toMatch(/2\/2\/2/);
    expect(bad([pikachu, female], '25&female&0*&1attack').join()).toMatch(/2\/2\/2/);
  });
  it('every string, and every level up to the last one a keeper is protected at', () => {
    const base = get('azumarill').base, e: Entry = { label: 'a', scope: [184], keepers: [[3, 3, 3]], levelCaps: { '3,3,3': 30 } };
    const cp = (L: number) => cpOf(base, [3, 3, 3], L);
    expect(keeperCheck([e], [piece('184&4attack'), piece(`184&cp${cp(1)}`)], dexInfo).failures).toEqual(['a: piece 2 would transfer #184 (johto) 3/3/3 at level 1']);
    expect(bad([e], `184&cp${cp(30)}`)).not.toEqual([]);
    expect(bad([e], `184&cp${cp(30.5) + 1}-`)).toEqual([]);
    expect(bad([{ ...e, levelCaps: undefined }], `184&cp${cp(51)}-`)).not.toEqual([]);
  });
});

describe('when many keepers would be selected', () => {
  it('stops after 21 of them, and says that it did', () => {
    const e = (n: number): Entry => ({ label: 'a', scope: [184], keepers: ALL_IVS.slice(0, n) });
    const found = (n: number) => { const { failures, stopped } = keeperCheck([e(n)], [piece('184')], dexInfo); return [failures.length, stopped]; };
    expect(found(20)).toEqual([20, false]);
    expect(found(21)).toEqual([21, true]);
    expect(found(500)).toEqual([21, true]);
    expect(verify([e(500)], [piece('184')], dexInfo)).toMatchObject({ ok: false, leftoverShare: NaN });
  });
  it('stops at the first form no entry covers', () => {
    const e: Entry = { label: 'a', scope: [52], formTerms: ['galar'], keepers: [] };
    const { failures, stopped } = keeperCheck([e], [piece('52&0attack')], dexInfo);
    expect([failures.length, stopped]).toEqual([1, true]);
    expect(failures[0]).toMatch(/excluded .* form of #52/);
  });
});

describe('species the strings can not select at all', () => {
  const e: Entry = { label: 'a', scope: [184], keepers: [[15, 15, 15]] };
  const blind = (...texts: string[]) => blindEntries([e], texts.map((t) => piece(t)), dexInfo);
  it('are found by CP and HP as well as by IVs', () => {
    expect(blind('184&cp10-')).toEqual([]);
    expect(blind('184&cp10-20')).toEqual([]); // at level 1 only
    expect(blind('184&cp9000-')).toEqual(['a']);
    expect(blind('184&cp9000-', '184&3attack')).toEqual([]);
    expect(blind('184&4*')).toEqual(['a']); // only the keeper
    expect(blind('183')).toEqual(['a']);
  });
  it('look at CP and HP at the levels wild ones have', () => {
    const one: Entry = { label: 'a', scope: [184], keepers: ALL_IVS.filter((iv) => iv.join() !== '1,2,3') }, base = get('azumarill').base;
    const at = (L: number) => blindEntries([one], [piece(`184&cp${cpOf(base, [1, 2, 3], L)}`)], dexInfo);
    for (const L of [1, 5, 10, 15, 20, 25, 30, 35]) expect(at(L), `level ${L}`).toEqual([]);
    for (const L of [6, 11, 21, 29, 31, 36, 50]) expect(at(L), `level ${L}`).toEqual(['a']);
  });
  it('are not those with every IV kept, nor one that another of its entries sorts', () => {
    expect(blindEntries([{ ...e, keepers: [...ALL_IVS] }], [piece('184&4*')], dexInfo)).toEqual([]);
    expect(blindEntries([e, { ...e, scope: [183] }], [piece('183')], dexInfo)).toEqual([]);
    expect(blindEntries([e], [], dexInfo)).toEqual([]);
  });
  it("go by what the player's own terms say about forms", () => {
    expect(blindEntries([e], [piece('184&!johto', '184')], dexInfo)).toEqual(['a']);
    expect(blindEntries([e], [piece('184&!traded&!kanto', '184')], dexInfo)).toEqual([]);
  });
  it('make the whole of it left to check when a protection hides them', () => {
    const armored: Entry = { label: 'm', scope: [150], formTerms: ['costume'], keepers: [[15, 15, 15]] };
    expect(leftover([armored], [piece('150&costume')], dexInfo, ['!costume'])).toEqual({ share: 1, each: { m: null } });
    expect(leftover([armored], [piece('150&costume')], dexInfo)).toEqual({ share: 0, each: { m: 0 } });
    expect(leftover([armored, e], [piece('184')], dexInfo, ['!costume'])).toEqual({ share: 0, each: { m: null, a: 0 } });
  });
});

describe('how much is left to check', () => {
  const SAMPLE_WILD_LEVELS = [1, 5, 10, 15, 20, 25, 30, 35];
  /** Counted the slow way: every IV at every level, one Pokémon at a time. */
  const count = (dex: number, form: Form, keep: IV[], texts: string[]) => {
    const info = dexInfo(dex), found = texts.map(compile), shares = basesOf(info, form).map((base) => {
      let left = 0, all = 0;
      for (const iv of ALL_IVS) if (!keep.some((k) => k.join() === iv.join())) for (const L of SAMPLE_WILD_LEVELS) { all++; if (!found.some((p) => p(plain(dex, info, iv, L, form, base)))) left++; }
      return left / all;
    });
    return shares.reduce((a, b) => a + b, 0) / shares.length;
  };
  const check = (entries: Entry[], texts: string[], want: Record<string, number>, share: number) => {
    const got = leftover(entries, texts.map((t) => piece(t)), dexInfo);
    for (const [label, x] of Object.entries(want)) expect(got.each[label], label).toBeCloseTo(x, 10);
    expect(got.share).toBeCloseTo(share, 10);
  };
  const johto: Form = { region: 'johto' }, some: IV[] = [[0, 15, 15], [4, 5, 6], [15, 15, 15]];
  it('is every IV and wild level that none of the strings finds, but for the keepers', () => {
    for (const texts of [['184&1-4attack'], ['184&cp500-900'], ['184&hp80-120&0-2defense', '184&cp-300', '184&4attack'], ['184&1attack', '184&cp1000-&2attack,hp-90'], ['184&cp1190-1260'], ['184&cp1370-1430']]) {
      const share = count(184, johto, some, texts);
      expect(share, texts.join()).toBeGreaterThan(0);
      check([{ label: 'a', scope: [184], keepers: some }], texts, { a: share }, share);
    }
  });
  it('averages over stats a search can not tell apart, and counts a number once', () => {
    const deoxys: Form = { region: 'hoenn' }, texts = ['386&cp700-', '184&cp600-'];
    const d = count(386, deoxys, some, texts), a = count(184, johto, some, texts);
    check([{ label: 'd', scope: [386], keepers: some }, { label: 'a', scope: [184], keepers: some }], texts, { d, a }, (d * (4096 - 3) + a * (4096 - 3)) / (2 * (4096 - 3)));
  });
  it("counts a Pokémon two entries sort for both, and neither one's keepers", () => {
    const more: IV[] = [[7, 7, 7], [8, 8, 8]], texts = ['183-184&2-4attack', '183-184&cp200-400'];
    const both = count(183, johto, [...some, ...more], texts), one = count(184, johto, some, texts);
    const n1 = 4096 - 5, n2 = 4096 - 3;
    check([{ label: 'a', scope: [183, 184], keepers: some }, { label: 'm', scope: [183], keepers: more }], texts, { m: both, a: (both * n1 + one * n2) / (n1 + n2) }, (both * n1 + one * n2) / (n1 + n2));
  });
});

describe('numbers in a search', () => {
  it('take in both ends of a range, one number alone, and everything up from or down to one', () => {
    const at: Record<string, (v: number) => Parameters<typeof mon>[1]> = { cp: (v) => ({ cp: v }), hp: (v) => ({ hp: v }), age: (v) => ({ ageDays: v }), buddy: (v) => ({ buddy: v }), mega: (v) => ({ mega: [v] }), '': (v) => ({ dex: v }) };
    for (const [word, over] of Object.entries(at)) {
      const found = (range: string) => [0, 1, 2, 3, 4, 5].filter((v) => compile(word + range)(mon([1, 1, 1], over(v))));
      expect([found('2'), found('2-4'), found('3-'), found('-2')], word).toEqual([[2], [2, 3, 4], [3, 4, 5], [0, 1, 2]]);
    }
  });
  it.each(['', 'cp', 'hp', 'cp1-2-3', 'azumarill', '-', '5attack5', '3stars', '4**', 'x1', '1x', 'xcp10', 'cp10x', '@3', '@3azumarill', '!2attack', '!mega0', '0-2*'])('refuse what the game would not read as one: "%s"', (t) => {
    if (t) expect(() => compile(t)).toThrow();
    else expect(compile(t)(mon([1, 1, 1]))).toBe(true); // nothing typed: everything
  });
});

describe('words about forms', () => {
  it('a word the form does not say could go either way', () => {
    const f: Form = { region: 'johto' };
    for (const w of ['male', 'xxl', 'costume', 'steel', 'shiny']) { expect(wordHolds(184, f, w), w).toBeUndefined(); expect(wordHolds(184, f, `!${w}`), w).toBeUndefined(); expect(formPasses(184, f, [w]), w).toBe(true); }
  });
  it('read numbers, ranges, regions and capitals as the search does', () => {
    const f: Form = { region: 'galar', gender: 'male', size: 'xl', costume: 'plain', types: ['ghost'] };
    const holds: [string, boolean][] = [['184', true], ['183', false], ['183-185', true], ['180-183', false], ['185-190', false], ['!184', false], ['galar', true], ['!alola', true], ['male', true], ['female', false], ['xl', true], ['xxl', false], ['costume', false], ['ghost', true], ['steel', false]];
    for (const [w, want] of holds) expect(wordHolds(184, f, w), w).toBe(want);
    expect(formPasses(184, f, ['!GALAR'])).toBe(false);
    expect(formPasses(184, f, ['183, Galar'])).toBe(true);
  });
  it('know every region, in the model of the search too', () => {
    const regions = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea'];
    for (const region of regions) for (const w of regions) {
      expect(wordHolds(1, { region }, w)).toBe(region === w);
      expect(compile(w)(mon([0, 0, 0], { region }))).toBe(region === w);
    }
  });
  it('write numbers in order, three or more in a row as a range', () => {
    expect(dexTerms([300, 260, 258, 259, 7, 8, 8])).toEqual(['7', '8', '258-260', '300']);
    expect(dexTerms([])).toEqual([]);
  });
  it('tell any forms from any others: each other one meets a word, and none of these does', () => {
    const { rand, pick } = prng(41);
    const dexes = [25, 26, 52, 53, 150, 263, 264, 413, 479, 678, 711, 862, 876, 916];
    const cells: Cell[] = dexes.flatMap((dex) => SPECIES.filter((s) => s.dex === dex).flatMap(rowForms).map((form) => ({ dex, form })))
      .filter((c, i, all) => all.findIndex((x) => x.dex === c.dex && formKey(x.form) === formKey(c.form)) === i);
    const hit = (c: Cell, words: string[]) => words.map((w) => { expect(w).toMatch(/^!?(\d+(-\d+)?|[a-z]+)$/); return wordHolds(c.dex, c.form, w); });
    for (let t = 0; t < 400; t++) {
      const from = pick(dexes), some = cells.filter((c) => rand() < 0.4 || c.dex === from), these = some.filter(() => rand() < 0.4);
      const parts = tellApart(these, some);
      expect(parts.flatMap((p) => p.cells).map((c) => `${c.dex} ${formKey(c.form)}`).sort()).toEqual(these.map((c) => `${c.dex} ${formKey(c.form)}`).sort());
      for (const p of parts) for (const c of some) {
        const h = hit(c, p.words);
        if (p.cells.includes(c)) expect(h.every((x) => x === false)).toBe(true); else expect(h).toContain(true);
      }
    }
  });
  it('are as few and as short as will do', () => {
    const cell = (id: string): Cell => ({ dex: get(id).dex, form: formOf(id) });
    expect(wordsForOthers([cell('azumarill')], [cell('azumarill')])).toEqual([]);
    expect(wordsForOthers([cell('persian_alolan')], [cell('persian'), cell('persian_alolan')])).toEqual(['!alola']);
    expect(wordsForOthers([cell('raichu')], [cell('pikachu'), cell('raichu')])).toEqual(['25']);
    expect(wordsForOthers([cell('swampert')], [cell('swampert'), cell('bulbasaur'), cell('ivysaur'), cell('venusaur'), cell('mewtwo')])).toEqual(['!260']);
  });
});

describe('Pokémon judged alike', () => {
  it('are handled together only when they keep the same IVs up to the same level, and know every card they are for', () => {
    const e = (label: string, scope: number[], keepers: IV[], cap?: number): Entry => ({ label, scope, keepers, ...(cap ? { levelCaps: Object.fromEntries(keepers.map((k) => [k.join(), cap])) } : {}) });
    const cases = (...es: Entry[]) => judge(es, dexInfo).flatMap((g) => g.cases.map((c) => [c.cells.map((x) => x.dex), c.by]));
    // #184 is on both cards, and so are its keepers; the order they are listed in doesn't matter
    expect(cases(e('A', [183, 184], [[1, 1, 1], [2, 2, 2]]), e('B', [184], [[2, 2, 2], [1, 1, 1]]))).toEqual([[[183, 184], [0, 1]]]);
    expect(cases(e('A', [183, 184], [[1, 1, 1]], 20), e('B', [184], [[1, 1, 1]], 30))).toEqual([[[183], [0]], [[184], [0, 1]]]);
    expect(cases(e('A', [183, 184], [[1, 1, 1]], 20), e('B', [184], [[1, 1, 1]]))).toEqual([[[183], [0]], [[184], [0, 1]]]);
  });
});
