import { describe, expect, it } from 'vitest';
import { ALL_IVS, DEFAULT_GUARDS, buildTransfer, compile, keepers, mergeOverlapping, topKeepers, verify, type Entry } from '../../src/engine';
import { dexInfo, familyDex, formBases, formTerms } from '../../src/data';
import { get } from '../helpers';

const base = { useStars: false, guards: [] as string[], extraTerms: [] as string[], maxLen: 4999 };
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
    for (const p of r.pieces) { expect(p.text.length).toBeLessThanOrEqual(150); expect(p.note).toMatch(/Azumarill: transfers/); }
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(true);
  });
  it('warns when even a single cell does not fit', () => {
    const r = buildTransfer([azuEntry()], { ...base, maxLen: 20, guards: DEFAULT_GUARDS });
    expect(r.warnings.join()).toMatch(/even after splitting/);
  });
  it('spends spare characters on CP and HP terms when it knows form stats', () => {
    const plain = buildTransfer([azuEntry()], { ...base, useStars: true });
    const refined = buildTransfer([azuEntry()], { ...base, useStars: true, formBases });
    expect(refined.refined).toBe(true);
    expect(refined.pieces[0].text).toMatch(/(^|[,&])(cp|hp)\d/);
    expect(refined.pieces[0].text.length).toBeLessThanOrEqual(4999);
    const v1 = verify([azuEntry()], plain.pieces, dexInfo), v2 = verify([azuEntry()], refined.pieces, dexInfo);
    expect(v2.ok).toBe(true);
    expect(v2.leftoverShare).toBeLessThan(v1.leftoverShare);
  });
  it('gives each family member its own groups with perDex', () => {
    const r = buildTransfer([azuEntry()], { ...base, formBases, perDex: true });
    for (const d of [183, 184, 298]) expect(r.pieces[0].text).toContain(`!${d},`);
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(true);
  });
  it('checks only the given keeper levels in fresh-catch mode', () => {
    const lv = Array.from({ length: 35 }, (_, i) => i + 1);
    const r = buildTransfer([azuEntry()], { ...base, formBases, keeperLevels: lv, extraTerms: ['age0'] });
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
    const r = buildTransfer(es, { ...base, useStars: true, formBases });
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
    const tight = buildTransfer(es, { ...base, useStars: true, formBases, maxLen: 1800 });
    const each = buildTransfer(es, { ...base, useStars: true, formBases, pack: 0 });
    expect(each.pieces).toHaveLength(3);
    expect(tight.pieces.length).toBeLessThan(3 * 2);
    for (const r of [tight, each]) {
      for (const p of r.pieces) expect(p.text.length).toBeLessThanOrEqual(r === tight ? 1800 : 4999);
      expect(verify(es, r.pieces, dexInfo).ok).toBe(true);
    }
    expect(verify(es, each.pieces, dexInfo).leftoverShare).toBeLessThan(verify(es, buildTransfer(es, { ...base, useStars: true, formBases }).pieces, dexInfo).leftoverShare);
  });
});

describe('level caps', () => {
  it('stops protecting a keeper past its cap level, and only there', () => {
    const e: Entry = { ...azuEntry(), levelCaps: Object.fromEntries(azuEntry().keepers.map((k) => [k.join(','), 30])) };
    const r = buildTransfer([e], { ...base, useStars: true, formBases });
    expect(verify([e], r.pieces, dexInfo).ok).toBe(true);
    const uncapped = buildTransfer([azuEntry()], { ...base, useStars: true, formBases });
    expect(verify([e], r.pieces, dexInfo).leftoverShare).toBeLessThanOrEqual(verify([azuEntry()], uncapped.pieces, dexInfo).leftoverShare);
    // the capped strings may select a keeper above level 30, which the uncapped check catches
    expect(verify([azuEntry()], r.pieces, dexInfo).ok).toBe(false);
  });
  it('merges caps by taking the higher one', () => {
    const a: Entry = { label: 'A', scope: [184], keepers: [[1, 1, 1], [2, 2, 2]], levelCaps: { '1,1,1': 20, '2,2,2': 25 } };
    const b: Entry = { label: 'B', scope: [184], keepers: [[1, 1, 1], [3, 3, 3]], levelCaps: { '1,1,1': 30 } };
    const m = mergeOverlapping([a, b])[0];
    expect(m.levelCaps).toEqual({ '1,1,1': 30, '2,2,2': 25 });
    expect(m.keepers).toHaveLength(3); // 3/3/3 has no cap, so it is protected at every level
  });
});

describe('mergeOverlapping', () => {
  it('merges entries that share a Pokedex number, keeping the union of keepers', () => {
    const a: Entry = { label: 'A', scope: [183, 184], formTerms: ['!galar'], keepers: [[1, 1, 1]] };
    const b: Entry = { label: 'B', scope: [184], formTerms: ['!galar', '!alola'], keepers: [[1, 1, 1], [2, 2, 2]] };
    const c: Entry = { label: 'C', scope: [308], keepers: [[3, 3, 3]] };
    const m = mergeOverlapping([a, b, c]);
    expect(m).toHaveLength(2);
    expect(m[0].label).toBe('A + B');
    expect(m[0].scope.sort()).toEqual([183, 184]);
    expect(m[0].keepers).toHaveLength(2);
    expect(m[0].formTerms).toEqual(['!galar']);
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
  it('trusts user terms only as narrowing', () => {
    const e: Entry = { label: 'a', scope: [184], keepers: [[15, 15, 15]] };
    expect(verify([e], [{ text: '184&!traded', note: '' }], dexInfo, undefined, ['!traded']).ok).toBe(false);
    expect(compile('184&4attack&!traded', ['!traded'])).toBeTypeOf('function');
  });
});

describe('merging entries whose forms differ', () => {
  const regions = (dex: number) => (({ 52: ['kanto', 'alola', 'galar'], 104: ['kanto'], 105: ['kanto', 'alola'], 25: ['kanto'], 26: ['kanto', 'alola'] } as Record<number, string[]>)[dex] ?? ['kanto']).map((region) => ({ region }));
  const e = (label: string, scope: number[], formTerms: string[]): Entry => ({ label, scope, formTerms, keepers: [[15, 15, 15]] });
  it('covers exactly the forms either entry covers', () => {
    expect(mergeOverlapping([e('Meowth', [52], ['!alola', '!galar']), e('Alolan Meowth', [52], ['alola'])], regions)[0].formTerms).toEqual(['!galar']);
    expect(mergeOverlapping([e('Pikachu', [25], []), e('Raichu', [25, 26], ['!alola'])], regions)[0].formTerms).toEqual(['!alola']);
    expect(mergeOverlapping([e('Meowth', [52], ['!alola', '!galar']), e('Alolan', [52], ['alola']), e('Galarian', [52], ['galar'])], regions)[0].formTerms).toEqual([]);
  });
  it('limits a form to one Pokedex number when another number needs it', () => {
    // Cubone (kanto) stays; of Marowak, only the Alolan form
    expect(mergeOverlapping([e('Cubone', [104], []), e('Alolan Marowak', [104, 105], ['alola'])], regions)[0].formTerms).toEqual(['!105,!kanto']);
  });
  it('keeps only shared terms without region data', () => {
    expect(mergeOverlapping([e('Meowth', [52], ['!alola', '!galar']), e('Alolan Meowth', [52], ['alola'])])[0].formTerms).toEqual([]);
  });
});

describe('genders', () => {
  const female: Entry = { label: 'Indeedee (Female)', scope: [876], formTerms: ['female'], keepers: [[15, 15, 15]] };
  const male: Entry = { label: 'Indeedee (Male)', scope: [876], formTerms: ['male'], keepers: [[0, 15, 15]] };
  const regions = () => [{ region: 'galar' }];
  it('builds a female-only string that never touches males', () => {
    const r = buildTransfer([female], { ...base, formBases, forms: regions });
    expect(r.pieces[0].text).toMatch(/(^|&)female(&|$)/);
    expect(verify([female], r.pieces, dexInfo).failures).toEqual([]);
    expect(verify([female], [{ text: '876', note: '' }], dexInfo).failures.join()).toMatch(/excluded galar male form/);
  });
  it('shares one string between both genders, judging each by its own keepers', () => {
    expect(mergeOverlapping([female, male], regions)[0].formTerms).toEqual([]);
    const r = buildTransfer([female, male], { ...base, formBases, forms: regions });
    expect(verify([female, male], r.pieces, dexInfo).failures).toEqual([]);
  });
  it('limits one gender to one Pokedex number when needed', () => {
    const lechonkLine: Entry = { label: 'Oinkologne', scope: [915, 916], formTerms: ['male'], keepers: [[15, 15, 15]] };
    const lechonk: Entry = { label: 'Lechonk', scope: [915], formTerms: [], keepers: [[15, 15, 15]] };
    expect(mergeOverlapping([lechonkLine, lechonk], () => [{ region: 'paldea' }])[0].formTerms).toEqual(['!916,!female']);
  });
});

describe('pumpkin sizes', () => {
  const forms = (dex: number) => (dex === 710 || dex === 711 ? ['xxs', 'xs', 'm', 'xl', 'xxl'].map((size) => ({ region: 'kalos', size })) : [{ region: 'kalos' }]);
  const large: Entry = { label: 'Gourgeist (Large)', scope: [710, 711], formTerms: ['xl'], keepers: [[15, 15, 15]] };
  const average: Entry = { label: 'Gourgeist (Average)', scope: [711], formTerms: ['!xxs', '!xs', '!xl', '!xxl'], keepers: [[0, 15, 15]] };
  it('builds a Large-only string that never touches other sizes', () => {
    const r = buildTransfer([large], { ...base, formBases, forms });
    expect(verify([large], r.pieces, dexInfo).failures).toEqual([]);
    expect(verify([large], [{ text: '710,711', note: '' }], dexInfo).failures.join()).toMatch(/excluded kalos (xxs|xs|m|xxl) form/);
  });
  it('shares strings between sizes, naming the Average ones by what they lack', () => {
    expect(mergeOverlapping([large, average], forms)[0].formTerms).toEqual(['!710,!xxs', '!710,!xs', '!710,xxs,xs,xl,xxl', '!710,!xxl', '!711,!xxs', '!711,!xs', '!711,!xxl']);
    const r = buildTransfer([large, average], { ...base, formBases, forms });
    expect(verify([large, average], r.pieces, dexInfo).failures).toEqual([]);
  });
});

describe('a species whose every IV is kept', () => {
  const all = (label: string, scope: number[], levelCaps?: Record<string, number>): Entry => ({ label, scope, keepers: [...ALL_IVS], levelCaps });
  it('gets no string of its own, which could never select anything, and says so', () => {
    for (const useStars of [true, false]) {
      const r = buildTransfer([all('Swampert', [258, 259, 260]), azuEntry()], { ...base, useStars, formBases });
      expect(r.pieces.map((p) => p.text).join()).not.toMatch(/\b260\b/);
      expect(r.pieces.length).toBeGreaterThan(0);
      expect(r.warnings.join()).toMatch(/Swampert: .*nothing can be transferred safely/);
    }
  });
  it('still gets one when some IVs stop being keepers above a level', () => {
    const caps = Object.fromEntries(ALL_IVS.map((iv) => [iv.join(','), 20]));
    const r = buildTransfer([all('X', [184], caps)], { ...base, useStars: true, formBases });
    expect(verify([all('X', [184], caps)], r.pieces, dexInfo).ok).toBe(true);
  });
  it('is merged with another card of its line in no time', () => {
    const t = performance.now();
    buildTransfer([all('Mega Swampert', [258, 259, 260]), all('Swampert', [258, 259, 260])], { ...base, useStars: true, formBases });
    expect(performance.now() - t).toBeLessThan(1500); // took 3 seconds, times 12 in another language, when each keeper was looked up in a list
  });
});
