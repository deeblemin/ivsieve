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
    expect(r.pieces[0].note).toMatch(/All 2 species/);
    expect(r.pieces[0].text.startsWith('184,308&')).toBe(true);
    expect(verify([e1, e2], r.pieces, dexInfo).ok).toBe(true);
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
