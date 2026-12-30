import { describe, expect, it } from 'vitest';
import { compile } from '../../src/engine';
import { mon } from '../helpers';

describe('search bar model', () => {
  it('binds OR tighter than AND, with every separator the game accepts', () => {
    for (const q of ['4attack,4defense&4hp', '4attack:4defense|4hp', '4attack;4defense&4hp']) {
      const p = compile(q);
      expect(p(mon([15, 0, 15]))).toBe(true);
      expect(p(mon([15, 0, 0]))).toBe(false);
      expect(p(mon([0, 15, 15]))).toBe(true);
    }
  });
  it('rejects forms that fail on real devices', () => {
    expect(() => compile('!0-1attack')).toThrow(/unsupported/);
    expect(() => compile('!0attack')).toThrow(/unsupported/);
    expect(() => compile('3-4*')).toThrow(/unsupported/);
  });
  it('rejects terms it does not model', () => {
    expect(() => compile('pikachu')).toThrow(/not modelled/);
    expect(() => compile('cp')).toThrow();
  });
  it('handles appraisal ranges and stars', () => {
    expect(compile('2-4attack')(mon([6, 0, 0]))).toBe(true);
    expect(compile('0-1attack,4attack')(mon([15, 0, 0]))).toBe(true);
    expect(compile('0-1attack,4attack')(mon([11, 0, 0]))).toBe(false);
    expect(compile('3*,4*')(mon([15, 15, 10]))).toBe(true);
    expect(compile('0*')(mon([15, 15, 10]))).toBe(false);
  });
  it('handles CP, HP and age ranges, open on either side', () => {
    expect(compile('cp10-')(mon([0, 0, 0]))).toBe(true);
    expect(compile('cp-400')(mon([0, 0, 0]))).toBe(false);
    expect(compile('cp500')(mon([0, 0, 0]))).toBe(true);
    expect(compile('hp90-110')(mon([0, 0, 0]))).toBe(true);
    expect(compile('hp101-')(mon([0, 0, 0]))).toBe(false);
    expect(compile('age0')(mon([0, 0, 0], { ageDays: 0 }))).toBe(true);
    expect(compile('age0')(mon([0, 0, 0], { ageDays: 3 }))).toBe(false);
  });
  it('handles Pokedex numbers, ranges and families', () => {
    expect(compile('183,184')(mon([0, 0, 0]))).toBe(true);
    expect(compile('1-151')(mon([0, 0, 0]))).toBe(false);
    expect(compile('+183')(mon([0, 0, 0]))).toBe(true);
    expect(compile('!+183')(mon([0, 0, 0]))).toBe(false);
  });
  it('gives a Pokémon the answer for its own number, whichever was asked about first', () => {
    const p = compile('25,133-135&!133,0attack&!134,!135'), at = (dex: number, iv: [number, number, number]) => p(mon(iv, { dex }));
    for (let round = 0; round < 2; round++) {
      expect([at(133, [0, 9, 9]), at(133, [9, 9, 9]), at(25, [9, 9, 9]), at(134, [9, 9, 9]), at(135, [9, 9, 9]), at(26, [0, 0, 0])]).toEqual([true, false, true, true, true, false]);
    }
  });
  it('handles tags, flags and regions, case-insensitively', () => {
    expect(compile('184&!#&!shiny')(mon([0, 0, 0], { tags: new Set(['keep']) }))).toBe(false);
    expect(compile('#keep')(mon([0, 0, 0], { tags: new Set(['keep']) }))).toBe(true);
    expect(compile('183,184&!SHINY')(mon([0, 0, 0], { flags: new Set(['shiny']) }))).toBe(false);
    expect(compile('!@special')(mon([0, 0, 0], { flags: new Set(['@special']) }))).toBe(false);
    expect(compile('galar')(mon([0, 0, 0], { region: 'galar' }))).toBe(true);
    expect(compile('!galar')(mon([0, 0, 0], { region: 'galar' }))).toBe(false);
  });
  it('refuses a word it does not know, rather than guess', () => {
    expect(() => compile('184&!pvp')).toThrow();
  });
  it('reads @3move as "no second charged attack", and types', () => {
    expect(compile('@3move')(mon([0, 0, 0]))).toBe(true);
    expect(compile('@3move')(mon([0, 0, 0], { secondAttack: 'fire' }))).toBe(false);
    expect(compile('steel')(mon([0, 0, 0], { types: ['steel'] }))).toBe(true);
    expect(compile('!413,steel')(mon([0, 0, 0], { dex: 413, types: [] }))).toBe(false);
  });
  it('ignores empty groups and stray spaces', () => {
    expect(compile(' 184 && 4attack ')(mon([15, 0, 0]))).toBe(true);
  });
});
