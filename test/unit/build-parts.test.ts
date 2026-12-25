/** What the builder decides on the way to the strings: which strategy wins, what stays out, and the exact text for fixed input. */
import { describe, expect, it } from 'vitest';
import { buildTransfer, compile, keeperCheck, verify, ALL_IVS, type BuildResult, type Entry, type IV } from '../../src/engine';
import { better, configsFor, optimize, outcomeOf, pickNext, type Candidate, type Outcome } from '../../src/app/optimize';
import { runTask, run } from '../../src/app/worker';
import { plan } from '../../src/app/plan';
import { example, rule } from '../../src/app/state';
import { eventOnly, eventSources, withMegas } from '../../src/app/evolve';
import { MEGAS, dexInfo, lineDex, rowForms } from '../../src/data';
import { plain, type DexInfo } from '../../src/engine/levels';
import { get } from '../helpers';

const opts = { infoOf: dexInfo, useStars: false, guards: [] as string[], extraTerms: [] as string[], maxLen: 5000 };
const picks = (r: BuildResult, id: string, iv: IV) => r.pieces.some((p) => compile(p.text)(plain(get(id).dex, dexInfo(get(id).dex), iv, 15, rowForms(get(id))[0], get(id).base)));

describe('a form that keeps every IV beside one that does not', () => {
  const all: Entry = { label: 'Persian', scope: [53], formTerms: ['!alola'], keepers: [...ALL_IVS] };
  const some: Entry = { label: 'Alolan Persian', scope: [53], formTerms: ['alola'], keepers: [[15, 15, 15]] };
  it('is left out by name, and the player hears that it stays', () => {
    const r = buildTransfer([all, some], opts);
    expect(verify([all, some], r.pieces, dexInfo).failures).toEqual([]);
    expect([picks(r, 'persian_alolan', [0, 5, 5]), picks(r, 'persian', [0, 5, 5])]).toEqual([true, false]);
    expect(r.warnings).toEqual(['Persian + Alolan Persian: every appraisal combination of #53 could hide a keeper, so it stays.']);
  });
  it('is still sorted above the last level it is kept at', () => {
    const capped: Entry = { ...all, levelCaps: Object.fromEntries(ALL_IVS.map((iv) => [iv.join(), 10])) };
    const r = buildTransfer([capped], opts);
    expect(verify([capped], r.pieces, dexInfo).ok).toBe(true);
  });
});

describe('the exact strings for fixed input', () => {
  // Stats and keepers are written out here, so a data refresh never changes this. If you meant to change what the builder
  // writes, look at the difference, then update it.
  const base = { atk: 112, def: 152, hp: 225 }, small = { atk: 37, def: 93, hp: 172 };
  const infoOf = (dex: number): DexInfo => ({ base: dex === 184 ? base : small, family: [183, 184], native: 'johto', variants: [], forms: [{ region: 'johto', base: dex === 184 ? base : small }] });
  const e: Entry = { label: 'A', scope: [183, 184], keepers: [[0, 15, 15], [1, 15, 14], [0, 14, 15], [2, 13, 15], [15, 15, 15], [0, 0, 0]], levelCaps: { '0,15,15': 45, '2,13,15': 30 } };
  const text = (o: object) => { const r = buildTransfer([e], { ...opts, infoOf, guards: ['!shiny', '!#'], ...o }); expect(verify([e], r.pieces, infoOf).ok).toBe(true); return r.pieces.map((p) => p.text); };
  it('stay as they are', () => {
    expect(text({ refine: false })).toMatchInlineSnapshot(`
      [
        "183,184&2-4attack,0-2defense,4defense,0-3hp&1-4attack,0-2defense,0-3hp&1-4attack,1-4defense,1-4hp&0attack,2-4attack,0-3defense,0-2hp,4hp&0-3attack,0-3defense,0-3hp&!shiny&!#",
      ]
    `);
    expect(text({ useStars: true, maxLen: 260 })).toMatchInlineSnapshot(`
      [
        "183,184&0-2attack&1-2attack,1-4defense,1-4hp,1*,2*,3*,4*&1-2attack,0-2defense,4defense,0-3hp,0*,2*,3*,4*&0attack,2attack,0-3defense,0-2hp,4hp,0*,1*,3*,4*&0attack,2attack,0-2defense,4defense,0-3hp,0*,1*,3*,4*&1-2attack,0-3defense,0-3hp,0*,1*,3*,4*&!shiny&!#",
        "183,184&3-4attack&3attack,0-3defense,0-3hp,0*,1*,2*,3*&!shiny&!#",
      ]
    `);
    expect(text({ useStars: true, perDex: true, maxLen: 420 })).toMatchInlineSnapshot(`
      [
        "183,184&0-2attack&0-2defense&184,1-2attack,1-2defense,1-4hp,1*,2*,3*,4*&183,1-2attack,1-2defense,1-4hp,1*,2*,3*,4*&!shiny&!#",
        "183,184&0-2attack&3-4defense&184,1-2attack,4defense,0-3hp,0*,2*,3*,4*&184,0attack,2attack,3defense,0-2hp,4hp,0*,1*,3*,4*,hp73&184,0attack,2attack,4defense,0-3hp,0*,1*,3*,4*,cp294-&184,1-2attack,3defense,0-3hp,0*,1*,3*,4*&183,1-2attack,4defense,0-3hp,0*,2*,3*,4*&183,0attack,2attack,3defense,0-2hp,4hp,0*,1*,3*,4*&183,0attack,2attack,4defense,0-3hp,0*,1*,3*,4*,cp1215-&183,1-2attack,3defense,0-3hp,0*,1*,3*,4*&!shiny&!#",
        "183,184&3-4attack&184,3attack,0-3defense,0-3hp,0*,1*,2*,3*&183,3attack,0-3defense,0-3hp,0*,1*,2*,3*&!shiny&!#",
      ]
    `);
    expect(text({ maxLen: 95, extraTerms: ['age0'] })).toMatchInlineSnapshot(`
      [
        "183,184&0-2attack&0-2defense&1-2attack,1-2defense,1-4hp&age0&!shiny&!#",
        "183,184&0-2attack&3-4defense&0-2hp&age0&!shiny&!#",
        "183,184&0-1attack&3-4defense&3-4hp&4defense,3hp&1attack,3hp&0attack,3defense,4hp&age0&!shiny&!#",
        "183,184&2attack&3-4defense&3-4hp&age0&!shiny&!#",
        "183,184&3-4attack&3attack,0-3defense,0-3hp&age0&!shiny&!#",
      ]
    `);
  });
});

describe('choosing a strategy', () => {
  const cand = (pieces: number, left: number): Candidate => ({ config: { useStars: true, perDex: false }, result: { pieces: Array.from({ length: pieces }, () => ({ text: '1', note: '' })), warnings: [], refined: false }, left });
  const as = (c: Candidate): Outcome => ({ result: c.result, check: { ok: true, failures: [], leftoverShare: c.left }, config: c.config, tried: 1 });
  it('goes by pastes first, or by what is left first', () => {
    const [few, clean] = [as(cand(1, 0.3)), as(cand(2, 0.1))];
    expect([better(few, clean), better(clean, few), better(few, clean, 'left'), better(clean, few, 'left')]).toEqual([true, false, false, true]);
    expect([better(few, few), better(few, few, 'left')]).toEqual([false, false]);
    expect(better(as(cand(1, 0.1)), as(cand(2, 0.1)), 'left')).toBe(true); // as clean, in fewer
    expect(better(as(cand(1, 0.1)), as(cand(1, 0.3)))).toBe(true);
  });
  it('takes the best that has not failed, the first of equals, and none when all have', () => {
    const cs = [cand(2, 0.2), cand(1, 0.2), cand(1, 0.1), cand(1, 0.1)];
    expect(pickNext(cs, new Set())).toBe(2);
    expect(pickNext(cs, new Set([2]))).toBe(3);
    expect(pickNext(cs, new Set([2, 3]))).toBe(1);
    expect(pickNext(cs, new Set([0, 1, 2, 3]))).toBe(-1);
    expect(pickNext([cand(3, 0.05), ...cs], new Set(), 'left')).toBe(0);
  });
  it('says what the fewest pastes would leave, where these take more', () => {
    const ok = { ok: true, failures: [], leftoverShare: 0 }, cs = [cand(3, 0.05), cand(1, 0.4), cand(1, 0.3), cand(2, 0.1)];
    expect(outcomeOf(cs[0], ok, 4, cs).fewest).toEqual({ pieces: 1, left: 0.3 });
    expect(outcomeOf(cs[2], ok, 4, cs)).not.toHaveProperty('fewest');
  });
  it('tries packing fewer species together only for several, when asked for fewest left', () => {
    const e = (scope: number[]): Entry => ({ label: 'x', scope, keepers: [] });
    expect(configsFor([e([1])])).toEqual([{ useStars: true, perDex: false, pack: 1 }, { useStars: false, perDex: false, pack: 1 }]);
    expect(configsFor([e([1, 2])])).toHaveLength(4);
    expect(configsFor([e([1])], 'left')).toHaveLength(2);
    expect(configsFor([e([1]), e([2])])).toHaveLength(2);
    expect([...new Set(configsFor([e([1]), e([2])], 'left').map((c) => c.pack))]).toEqual([1, 0.5, 0]);
  });
});

describe('a family too long for one paste', () => {
  it.each([['persian', 'meowth'], ['raichu', 'pikachu'], ['obstagoon', 'linoone', 'zigzagoon'], ['weavile', 'sneasel']])('still leaves out the forms no card sorts, in every part: %s', (...ids) => {
    const st = { ...example(), targets: ids.map((species, i) => ({ species, family: true, rules: [rule(i % 2 ? 'great' : 'little')] })) }, { entries } = plan(st);
    for (const maxLen of [250, 400, 600]) {
      const { pieces } = buildTransfer(entries, { useStars: false, guards: [], extraTerms: [], maxLen, infoOf: dexInfo });
      expect(pieces.length, `${maxLen}`).toBeGreaterThan(maxLen < 600 ? 1 : 0);
      expect(pieces.every((p) => p.text.length <= maxLen)).toBe(true);
      expect(keeperCheck(entries, pieces, dexInfo).failures).toEqual([]);
    }
  });
});

describe('the steps the page hands to its workers', () => {
  const input = { entries: [{ label: 'a', scope: [184], keepers: [[15, 15, 15]] as IV[] }], guards: ['!shiny'], extraTerms: [], maxLen: 5000 };
  it('build, check and compare as the whole job does', () => {
    const cands = configsFor(input.entries).map((config) => runTask({ kind: 'cand', input, config }).cand!);
    const best = cands[pickNext(cands, new Set())], whole = optimize(input)!;
    expect(best.result).toEqual(whole.result);
    expect(runTask({ kind: 'check', input, cand: best })).toEqual({ check: whole.check });
    expect(runTask({ kind: 'compare', input, compareLen: 200 }).compare!.result.pieces.every((p) => p.text.length <= 200)).toBe(true);
    expect(run({ id: 7, input, compareLen: 200 })).toMatchObject({ id: 7, outcome: { check: { ok: true } }, compare: { check: { ok: true } } });
  });
  it('refuse strings that select a keeper, and pass on what went wrong', () => {
    const cand = { config: { useStars: false, perDex: false }, result: { pieces: [{ text: '184', note: '' }], warnings: [], refined: false }, left: 0 };
    expect(runTask({ kind: 'check', input, cand }).check).toMatchObject({ ok: false, failures: [expect.stringMatching(/15\/15\/15/)] });
    const broken = { ...input, guards: ['!nonsense'] };
    expect(runTask({ kind: 'cand', input: broken, config: { useStars: false, perDex: false } }).error).toMatch(/not modelled/);
    expect(run({ id: 1, input: broken })).toMatchObject({ outcome: null, error: expect.stringMatching(/not modelled/) });
  });
});

describe('evolutions only some events allow', () => {
  it('are known by what can evolve and what comes of it', () => {
    expect(eventSources(get('raichu_alolan'))).toEqual({ scope: expect.arrayContaining([25, 172]), formTerms: [] });
    expect(eventSources(get('marowak_alolan'))!.scope).toEqual(lineDex(get('cubone')));
    expect(eventSources(get('raichu'))).toBeNull();
    expect(['raichu_alolan', 'exeggutor_alolan', 'marowak_alolan', 'persian_alolan', 'raichu'].map((id) => eventOnly(get(id)))).toEqual([true, true, true, false, false]);
  });
  it('each species is listed with its own Megas only', () => {
    expect(withMegas([get('charizard'), get('azumarill')]).map((x) => x.id)).toEqual(['charizard', 'charizard_mega_x', 'charizard_mega_y', 'azumarill']);
    expect(MEGAS.length).toBeGreaterThan(40);
  });
});
