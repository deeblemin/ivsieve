import { describe, expect, it } from 'vitest';
import { MAX_DAYS, MAX_RULES, MAX_TARGETS, decodeState, encodeState, example, linkValue, migrate, rule } from '../../src/app/state';

/** A link never loses part of itself quietly: whatever had to go to fit the page's limits is reported. */
describe('what a link loses to the limits', () => {
  const big = () => {
    const st = example();
    st.targets = Array.from({ length: MAX_TARGETS + 10 }, () => ({ species: 'azumarill', family: true, rules: Array.from({ length: MAX_RULES + 2 }, () => rule('great')) }));
    return st;
  };
  it('reports species and spreads over the caps, and keeps the rest', () => {
    const report: string[] = [];
    const st = migrate(big(), report); // a link the page itself makes never goes over: an older or edited one can
    expect(st.targets).toHaveLength(MAX_TARGETS);
    expect(st.targets.every((t) => t.rules.length === MAX_RULES)).toBe(true);
    expect(report).toEqual([
      `This link had ${MAX_TARGETS + 10} species, more than the ${MAX_TARGETS} one setup holds: only the first ${MAX_TARGETS} are here.`,
      `${MAX_TARGETS * 2} league rules were left out: one species holds at most ${MAX_RULES}.`,
    ]);
  });
  it('reports a day count over the maximum', () => {
    const report: string[] = [];
    expect(migrate({ ...example(), catchDays: 99999 }, report).catchDays).toBe(MAX_DAYS);
    expect(report).toEqual(['"Caught within (days)" was 99999, more than the 3,650 this page goes up to, so it is 3,650.']);
  });
  it('cuts extra protections only between terms, and says so', () => {
    const report: string[] = [];
    const terms = Array.from({ length: 80 }, (_, i) => `!tag${i}`).join('&');
    const st = migrate({ ...example(), extraGuards: terms }, report);
    expect(st.extraGuards.length).toBeLessThanOrEqual(500);
    expect(terms.startsWith(st.extraGuards + '&')).toBe(true); // whole terms only
    expect(report[0]).toMatch(/extra protections were longer than 500 characters/);
  });
  it('reports numbers cut to fit', () => {
    const report: string[] = [];
    migrate({ ...example(), targets: [{ species: 'azumarill', rules: [{ ...rule('great'), atkMax: '120.0000000000001' }] }] }, report);
    expect(report).toEqual(['Some numbers in the league rules were too long and were cut to 12 characters: check them.']);
  });
  it('reports nothing for a link within every limit', () => {
    const report: string[] = [];
    decodeState(encodeState(example()), report);
    expect(report).toEqual([]);
  });
});

describe('links copied with something stuck to the end', () => {
  const v = encodeState({ ...example(), catchDays: 7 });
  it.each([')', '.', ').', '"', ']', '>'])('opens a link ending in %j', (end) => {
    expect(decodeState(v + end).catchDays).toBe(7);
    expect(linkValue(`(see https://ivsieve.com/#s=${v}${end}`)).not.toBeNull();
  });
  it('still refuses a link cut short', () => {
    expect(() => decodeState(v.slice(0, -6))).toThrow();
  });
});

describe('extra protections from a link', () => {
  it('keeps terms a search can use, in any script', () => {
    const report: string[] = [];
    const ok = "!traded&!#pvp&!@1fire&!ピカチュウ&!mr. mime&!farfetch'd&!age0-30,cp-1500";
    expect(migrate({ ...example(), extraGuards: ok }, report).extraGuards).toBe(ok);
    expect(report).toEqual([]);
  });
  it('leaves out terms that could carry a web address or markup, without repeating them', () => {
    const report: string[] = [];
    const st = migrate({ ...example(), extraGuards: '!traded&visit https://evil.example/x&<b>hi</b>&!#pvp' }, report);
    expect(st.extraGuards).toBe('!traded&!#pvp');
    expect(report).toEqual(["2 extra protections had characters a search can't use, so they were left out. Check them under What to keep."]);
    expect(report.join(' ')).not.toMatch(/evil|<b>/);
  });
  it('never changes the settings it was given', () => {
    const raw = { ...example(), extraGuards: '!a&b/c' };
    migrate(raw);
    expect(raw.extraGuards).toBe('!a&b/c');
  });
});
