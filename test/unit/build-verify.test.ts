import { describe, expect, it } from 'vitest';
import { ALL_IVS, DEFAULT_GUARDS, buildTransfer, compile, judge, keepers, topKeepers, verify, type Entry } from '../../src/engine';
import { dexInfo, familyDex, formTerms } from '../../src/data';
import { get } from '../helpers';
import { cpuMs } from '../timing';

const base = { infoOf: dexInfo, refine: false, useStars: false, guards: [] as string[], extraTerms: [] as string[], maxLen: 4999 };
const azu = get('azumarill');
const azuEntry = (): Entry => ({ label: 'Azumarill', scope: familyDex(azu), formTerms: formTerms(azu, familyDex(azu)), keepers: topKeepers(azu.base, 1500, 50, true, 100, 'product') });

describe('buildTransfer', () => {
  it('starts with the scope and ends with extra terms then guards', () => {
    const r = buildTransfer([azuEntry()], { ...base, guards: ['!shiny', '!#'], extraTerms: ['age0'] });
    expect(r.pieces).toHaveLength(1);
    expect(r.pieces[0].text.startsWith('183,184,298&')).toBe(true);
    expect(r.pieces[0].text.endsWith('&age0&!shiny&!#')).toBe(true);
    expect(r.refined).toBe(false);
  });
  it('splits into several pieces under a small limit, each within it', () => {
    const r = buildTransfer([azuEntry()], { ...base, maxLen: 150 });
    expect(r.pieces.length).toBeGreaterThan(1);
    for (const p of r.pieces) { expect(p.text.length).toBeLessThanOrEqual(150); expect(p.note).toMatch(/^Azumarill, part \d+ of \d+$/); }
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(true);
  });
  it('warns when even a single cell does not fit', () => {
    const r = buildTransfer([azuEntry()], { ...base, maxLen: 20, guards: DEFAULT_GUARDS });
    expect(r.warnings.join()).toMatch(/even after splitting/);
  });
  it('spends spare characters on CP and HP terms when it knows form stats', () => {
    const plain = buildTransfer([azuEntry()], { ...base, useStars: true });
    const refined = buildTransfer([azuEntry()], { ...base, useStars: true, refine: true });
    expect(refined.refined).toBe(true);
    expect(refined.pieces[0].text).toMatch(/(^|[,&])(cp|hp)\d/);
    expect(refined.pieces[0].text.length).toBeLessThanOrEqual(4999);
    const v1 = verify([azuEntry()], plain.pieces, dexInfo), v2 = verify([azuEntry()], refined.pieces, dexInfo);
    expect(v2.ok).toBe(true);
    expect(v2.leftoverShare).toBeLessThan(v1.leftoverShare);
  });
  it('gives each family member its own groups with perDex', () => {
    const r = buildTransfer([azuEntry()], { ...base, refine: true, perDex: true });
    for (const d of [183, 184, 298]) expect(r.pieces[0].text).toContain(`!${d},`);
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(true);
  });
  it('checks only the given keeper levels in fresh-catch mode', () => {
    const lv = Array.from({ length: 35 }, (_, i) => i + 1);
    const r = buildTransfer([azuEntry()], { ...base, refine: true, keeperLevels: lv, extraTerms: ['age0'] });
    expect(verify([azuEntry()], r.pieces, dexInfo, lv).ok).toBe(true);
  });
  it('warns about rules with no keepers or nothing transferable', () => {
    expect(buildTransfer([{ label: 'X', scope: [184], keepers: [] }], base).warnings.join()).toMatch(/no IV combination/);
    expect(buildTransfer([{ label: 'X', scope: [184], keepers: [...ALL_IVS] }], base).warnings.join()).toMatch(/nothing can be transferred/);
  });
  it('selects every Pokemon in scope when there are no keepers', () => {
    const r = buildTransfer([{ label: 'X', scope: [184], keepers: [] }], base);
    const v = verify([{ label: 'X', scope: [184], keepers: [] }], r.pieces, dexInfo);
    expect(v.ok).toBe(true);
    expect(v.leftoverShare).toBe(0);
  });
  it('writes several species into one string when they fit', () => {
    const med = get('medicham');
    const e2: Entry = { label: 'Medicham', scope: [308], keepers: keepers(med.base, { cap: 1500, maxLevel: 50, bestBuddy: true, def: { min: 139 } }) };
    const e1: Entry = { label: 'Azumarill', scope: [184], keepers: azuEntry().keepers };
    const r = buildTransfer([e1, e2], base);
    expect(r.pieces).toHaveLength(1);
    expect(r.pieces[0].note).toBe('Azumarill, Medicham in one string');
    expect(r.pieces[0].text.startsWith('184,308&')).toBe(true);
    expect(verify([e1, e2], r.pieces, dexInfo).ok).toBe(true);
  });
});

describe('packing several species', () => {
  const stun = get('stunfisk_galarian');
  const stunEntry = (): Entry => ({ label: 'Stunfisk (Galarian)', scope: [618], formTerms: formTerms(stun, [618]), keepers: topKeepers(stun.base, 1500, 50, true, 100, 'product') });
  const med = get('medicham');
  const medEntry = (): Entry => ({ label: 'Medicham', scope: familyDex(med), formTerms: formTerms(med, familyDex(med)), keepers: topKeepers(med.base, 1500, 50, true, 100, 'product') });
  it('shares a paste with a regional form, keeping the other forms of its number out', () => {
    const es = [azuEntry(), stunEntry(), medEntry()];
    const r = buildTransfer(es, { ...base, useStars: true, refine: true });
    expect(r.pieces).toHaveLength(1);
    expect(r.pieces[0].text).toContain('&!618,galar&');
    const v = verify(es, r.pieces, dexInfo);
    expect(v.ok, v.failures.join('\n')).toBe(true);
    // a Unova Stunfisk is never selected, whatever its IVs
    const sel = compile(r.pieces[0].text);
    const info = dexInfo(618);
    for (const iv of [[0, 0, 1], [7, 7, 7], [15, 0, 3]] as const) {
      expect(sel({ dex: 618, family: info.family, iv: [...iv], cp: 500, hp: 80, flags: new Set(), tags: new Set(), ageDays: 0, region: 'unova' })).toBe(false);
    }
  });
  it('packs into as few pastes as fit, or one per species with pack 0', () => {
    const es = [azuEntry(), stunEntry(), medEntry()];
    const tight = buildTransfer(es, { ...base, useStars: true, refine: true, maxLen: 1800 });
    const each = buildTransfer(es, { ...base, useStars: true, refine: true, pack: 0 });
    expect(each.pieces).toHaveLength(3);
    expect(tight.pieces.length).toBeLessThan(3 * 2);
    for (const r of [tight, each]) {
      for (const p of r.pieces) expect(p.text.length).toBeLessThanOrEqual(r === tight ? 1800 : 4999);
      expect(verify(es, r.pieces, dexInfo).ok).toBe(true);
    }
    expect(verify(es, each.pieces, dexInfo).leftoverShare).toBeLessThan(verify(es, buildTransfer(es, { ...base, useStars: true, refine: true }).pieces, dexInfo).leftoverShare);
  });
});

describe('level caps', () => {
  it('stops protecting a keeper past its cap level, and only there', () => {
    const e: Entry = { ...azuEntry(), levelCaps: Object.fromEntries(azuEntry().keepers.map((k) => [k.join(','), 30])) };
    const r = buildTransfer([e], { ...base, useStars: true, refine: true });
    expect(verify([e], r.pieces, dexInfo).ok).toBe(true);
    const uncapped = buildTransfer([azuEntry()], { ...base, useStars: true, refine: true });
    expect(verify([e], r.pieces, dexInfo).leftoverShare).toBeLessThanOrEqual(verify([azuEntry()], uncapped.pieces, dexInfo).leftoverShare);
    // the capped strings may select a keeper above level 30, which the uncapped check catches
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(false);
  });
  it('merges caps by taking the higher one', () => {
    const a: Entry = { label: 'A', scope: [184], keepers: [[1, 1, 1], [2, 2, 2]], levelCaps: { '1,1,1': 20, '2,2,2': 25 } };
    const b: Entry = { label: 'B', scope: [184], keepers: [[1, 1, 1], [3, 3, 3]], levelCaps: { '1,1,1': 30 } };
    const m = judge([a, b], dexInfo)[0].cases.find((c) => c.by.length === 2)!;
    expect(m.levelCaps).toEqual({ '1,1,1': 30, '2,2,2': 25 });
    expect(m.keepers).toHaveLength(3); // 3/3/3 has no cap, so it is protected at every level
  });
});

describe('judge', () => {
  /** Which entries judge each number and form, as "52 kanto: Meowth". */
  const byForm = (es: Entry[]) => judge(es, dexInfo).flatMap((g) => g.cases.flatMap((c) => c.cells.map((x) => `${x.dex} ${[x.form.region, x.form.gender, x.form.size].filter(Boolean).join(' ')}: ${c.by.map((i) => es[i].label).join(' + ')}`))).sort();
  const e = (label: string, scope: number[], formTerms: string[], iv: [number, number, number] = [scope.length, 0, label.length]): Entry => ({ label, scope, formTerms, keepers: [iv] });
  it('groups entries that share a Pokedex number, and gives each number only the keepers of the entries that cover it', () => {
    const a = e('A', [183, 184], [], [1, 1, 1]), b = e('B', [184], [], [2, 2, 2]), c = e('C', [308], [], [3, 3, 3]);
    const m = judge([a, b, c], dexInfo);
    expect(m.map((g) => g.label)).toEqual(['A + B', 'C']);
    expect(m[0].cases.map((x) => [x.cells.map((y) => y.dex), x.keepers])).toEqual([[[183], [[1, 1, 1]]], [[184], [[1, 1, 1], [2, 2, 2]]]]);
  });
  it('judges each form by the entries that cover it, and lists the forms none does', () => {
    const one = [e('Meowth', [52], ['!alola', '!galar']), e('Alolan Meowth', [52], ['alola'])];
    expect(byForm(one)).toEqual(['52 alola: Alolan Meowth', '52 kanto: Meowth']);
    expect(judge(one, dexInfo)[0].out.map((x) => x.form.region)).toEqual(['galar']);
    expect(byForm([e('Pikachu', [25], []), e('Raichu', [25, 26], ['!alola'])])).toEqual(['25 kanto: Pikachu + Raichu', '26 kanto: Raichu']);
    // Cubone (Kanto) stays; of Marowak, only the Alolan form
    expect(byForm([e('Cubone', [104], []), e('Alolan Marowak', [105], ['alola'])])).toEqual(['104 kanto: Cubone', '105 alola: Alolan Marowak']);
  });
  it('tells genders and sizes apart where an entry does', () => {
    expect(byForm([e('Oinkologne', [915, 916], ['male']), e('Lechonk', [915], [])])).toEqual(['915 paldea female: Lechonk', '915 paldea male: Oinkologne + Lechonk', '916 paldea male: Oinkologne']);
  });
  it('handles Pokemon with the same keepers together, whichever entries they come from', () => {
    const m = judge([e('A', [183], [], [1, 1, 1]), e('B', [183, 184], [], [1, 1, 1])], dexInfo);
    expect(m[0].cases.map((c) => c.cells.map((x) => x.dex))).toEqual([[183, 184]]);
  });
  it("adds what another entry's Pokemon can also become, only where something sorts it", () => {
    const raichu: Entry = { ...e('Alolan Raichu', [26], ['alola'], [2, 2, 2]), also: { scope: [172, 25] } };
    const pikachu = e('Pikachu', [25], [], [1, 1, 1]);
    const all = judge([raichu, pikachu], dexInfo).flatMap((g) => g.cases.map((c) => [c.cells.map((x) => x.dex), c.keepers.length]));
    expect(all).toEqual([[[26], 1], [[25], 2]]);
  });
});

describe('verify', () => {
  it('accepts a correct string and reports leftovers between 0 and 1', () => {
    const r = buildTransfer([azuEntry()], base);
    const v = verify([azuEntry()], r.pieces, dexInfo);
    expect(v.ok).toBe(true);
    expect(v.leftoverShare).toBeGreaterThan(0);
    expect(v.leftoverShare).toBeLessThan(1);
  });
  it('catches a string that would select a keeper', () => {
    const r = buildTransfer([azuEntry()], base);
    const broken = r.pieces[0].text.split('&').slice(0, -1).join('&');
    const v = verify([azuEntry()], [{ text: broken, note: '' }], dexInfo);
    expect(v.ok).toBe(false);
    expect(v.failures[0]).toMatch(/would transfer #18[34]/);
  });
  it('catches a string that would select an excluded regional form', () => {
    const s = get('stunfisk');
    const e: Entry = { label: 's', scope: [618], formTerms: ['!galar'], keepers: [] };
    const v = verify([e], [{ text: '618', note: '' }], dexInfo);
    expect(v.ok).toBe(false);
    expect(v.failures.join()).toMatch(/excluded galar form/);
    void s;
  });
  it('lets one entry judge a form another entry leaves out, and builds for both', () => {
    const reg: Entry = { label: 'Stunfisk', scope: [618], formTerms: ['!galar'], keepers: [[0, 15, 15]] };
    const gal: Entry = { label: 'Stunfisk (Galarian)', scope: [618], formTerms: ['galar'], keepers: [[1, 15, 15]] };
    // a form neither covers is still protected
    expect(verify([reg, gal], [{ text: '618', note: '' }], dexInfo).failures.join()).not.toMatch(/excluded/);
    const r = buildTransfer([reg, gal], base);
    expect(r.pieces.length).toBeGreaterThan(0);
    expect(verify([reg, gal], r.pieces, dexInfo).failures).toEqual([]);
    expect(verify([reg], r.pieces, dexInfo).ok).toBe(false); // on its own, the regular entry would be selecting Galarian ones
  });
  it('catches CP terms that would select a keeper at some level', () => {
    const e: Entry = { label: 'a', scope: [184], keepers: [[15, 15, 15]] };
    expect(verify([e], [{ text: '184&cp-1000', note: '' }], dexInfo).ok).toBe(false);
  });
  it("never lets a keeper's safety rest on what the player typed", () => {
    const e: Entry = { label: 'a', scope: [184], keepers: [[15, 15, 15]] };
    const own = ['!4*', '!hatched'];
    expect(verify([e], [{ text: `184&${own.join('&')}`, core: '184', note: '' }], dexInfo).ok).toBe(false);
    const r = buildTransfer([e], { ...base, own });
    expect(r.pieces[0].text).toBe(`${r.pieces[0].core}&!4*&!hatched`);
    expect(verify([e], r.pieces, dexInfo).ok).toBe(true);
  });
});

describe('genders', () => {
  const female: Entry = { label: 'Indeedee (Female)', scope: [876], formTerms: ['female'], keepers: [[15, 15, 15]] };
  const male: Entry = { label: 'Indeedee (Male)', scope: [876], formTerms: ['male'], keepers: [[0, 15, 15]] };
  it('builds a female-only string that never touches males', () => {
    const r = buildTransfer([female], { ...base, refine: true });
    expect(r.pieces[0].text).toMatch(/(^|&)female(&|$)/);
    expect(verify([female], r.pieces, dexInfo).failures).toEqual([]);
    expect(verify([female], [{ text: '876', note: '' }], dexInfo).failures.join()).toMatch(/excluded galar male form/);
  });
  it('shares one string between both genders, judging each by its own keepers', () => {
    const r = buildTransfer([female, male], { ...base, refine: true });
    expect(verify([female, male], r.pieces, dexInfo).failures).toEqual([]);
  });
  it('limits one gender to one Pokedex number when needed', () => {
    const line: Entry = { label: 'Oinkologne', scope: [915, 916], formTerms: ['male'], keepers: [[15, 15, 15]] };
    const lechonk: Entry = { label: 'Lechonk', scope: [915], formTerms: [], keepers: [[15, 15, 15]] };
    const r = buildTransfer([line, lechonk], base);
    expect(r.pieces[0].text).toMatch(/^915,916&(915|!916),male&/);
    expect(verify([line, lechonk], r.pieces, dexInfo).failures).toEqual([]);
  });
});

describe('pumpkin sizes', () => {
  const large: Entry = { label: 'Gourgeist (Large)', scope: [710, 711], formTerms: ['xl'], keepers: [[15, 15, 15]] };
  const average: Entry = { label: 'Gourgeist (Average)', scope: [711], formTerms: ['!xxs', '!xs', '!xl', '!xxl'], keepers: [[0, 15, 15]] };
  it('builds a Large-only string that never touches other sizes', () => {
    const r = buildTransfer([large], { ...base, refine: true });
    expect(verify([large], r.pieces, dexInfo).failures).toEqual([]);
    expect(verify([large], [{ text: '710,711', note: '' }], dexInfo).failures.join()).toMatch(/excluded kalos (xxs|xs|m|xxl) form/);
  });
  it('shares strings between sizes, naming the Average ones by what they lack', () => {
    const r = buildTransfer([large, average], { ...base, refine: true });
    expect(verify([large, average], r.pieces, dexInfo).failures).toEqual([]);
  });
});

describe('a species whose every IV is kept', () => {
  const all = (label: string, scope: number[], levelCaps?: Record<string, number>): Entry => ({ label, scope, keepers: [...ALL_IVS], levelCaps });
  it('gets no string of its own, which could never select anything, and says so', () => {
    for (const useStars of [true, false]) {
      const r = buildTransfer([all('Swampert', [258, 259, 260]), azuEntry()], { ...base, useStars, refine: true });
      expect(r.pieces.map((p) => p.text).join()).not.toMatch(/\b260\b/);
      expect(r.pieces.length).toBeGreaterThan(0);
      expect(r.warnings.join()).toMatch(/Swampert: .*nothing can be transferred safely/);
    }
  });
  it('still gets one when some IVs stop being keepers above a level', () => {
    const caps = Object.fromEntries(ALL_IVS.map((iv) => [iv.join(','), 20]));
    const r = buildTransfer([all('X', [184], caps)], { ...base, useStars: true, refine: true });
    expect(verify([all('X', [184], caps)], r.pieces, dexInfo).ok).toBe(true);
  });
  it('is merged with another card of its line in no time', () => {
    const ms = cpuMs(() => { buildTransfer([all('Mega Swampert', [258, 259, 260]), all('Swampert', [258, 259, 260])], { ...base, useStars: true, refine: true }); });
    expect(ms).toBeLessThan(1500); // took 3 seconds, times 12 in another language, when each keeper was looked up in a list
  });
});
