// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { inScope, mistakes, newOnes, recording, report, together } from '../../scripts/plant-lib.mjs';

type Mistake = { file: string; start: number; end: number; text: string; kind: string; line: number; was: string; now: string; site: string };
type Site = { start: number; end: number };
const plant = (src: string, file = 'src/a.ts'): Mistake[] => mistakes(file, src).found;
const planted = (src: string) => plant(src).map((m) => src.slice(0, m.start) + m.text + src.slice(m.end));
const fresh = (now: string, old: string): string[] => newOnes(plant(now, 'src/b.ts'), plant(old)).map((m: Mistake) => m.now);

describe('the mistakes to plant', () => {
  it('are limits, conditions, numbers and steps left out', () => {
    expect(planted('function f(a) { return a < 5; }')).toEqual(['function f(a) { return a <= 5; }', 'function f(a) { return a < 6; }']);
    expect(planted('const wait = 60_000;')).toEqual(['const wait = 120000;']);
    expect(planted('if (a && b) go();')).toEqual(expect.arrayContaining(['if (true) go();', 'if (false) go();', 'if (a || b) go();', 'if (a) go();', 'if (b) go();', 'if (a && b) ;']));
    expect(planted('const x = list.filter((v) => v.ok).map(name);')).toEqual(['const x = list.map(name);']);
    expect(planted('const x = [...a, b];')).toEqual(['const x = [...[], b];']);
    expect(planted('const x = /^a$/i;')).toEqual(['const x = /a$/i;', 'const x = /^a/i;']);
  });
  it('leave out types, imports, wording and what only a developer reads', () => {
    expect(plant("import a from 'b'; type T = 1 | 'x'; interface I { a: 5 } const s = 'Pick a league first'; throw new Error('no' + 1);")).toEqual([]);
    expect(plant("function f() { console.warn('odd', 3 > 2); }").filter((m) => m.kind === 'text' || m.kind === 'step left out')).toEqual([]);
  });
  it('go into what the page runs and what builds its data', () => {
    expect(['src/main.ts', 'src/app/plan.ts', 'scripts/data-lib.mjs'].every(inScope)).toBe(true);
    expect(['src/vite-env.d.ts', 'src/data/species.json', 'test/a.test.ts', 'scripts/vitals.mjs', 'scripts/plant-lib.mjs'].some(inScope)).toBe(false);
  });
});

describe('telling new code from old', () => {
  const old = `const cap = 1500;
function keep(p) {
  if (p.cp <= cap && p.level > 20) return true;
  return p.iv >= 40;
}`;
  it('finds nothing new when code only moves to another file, line or depth', () => {
    expect(fresh(old, old)).toEqual([]);
    expect(fresh(`import { x } from './x';\n\n\nexport ${old.replace(/^/gm, '    ')}`, old)).toEqual([]);
    const loose = 'button.hidden = answers.length > 3 && !shown;'; // from the file itself into a function
    expect(fresh(`export function draw() { ${loose} }`, loose).filter((m) => m !== ';')).toEqual([]);
  });
  it('finds the changed line, and not its neighbours', () => {
    expect(fresh(old.replace('>= 40', '>= 41'), old)).toEqual(['p.iv > 41', '42']);
    expect(fresh(old.replace('return true', 'return early(p, 2)'), old)).toEqual([';', '3']);
  });
  it('takes a new function as new, even where a line is as short as one elsewhere', () => {
    expect(fresh(`${old}\nfunction other(p) { return p.iv >= 40; }`, old)).toEqual(['p.iv > 40', '41']);
  });
});

describe('recording what runs', () => {
  it('notes each statement and short function, and changes nothing else', () => {
    const src = 'const add = (a) => a + 1; function twice(a) { if (a > 2) return add(add(a)); return 0; } out.push(add(1), twice(1), [1].map((x) => ({ y: x + 1 }))[0].y);';
    const { sites, found } = mistakes('src/a.ts', src);
    const run = (s: string) => { const ran = new Set<number>(), out: number[] = []; new Function('globalThis', 'out', s)({ __ran: (id: number) => ran.add(id) }, out); return { ran, out }; };
    const { ran, out } = run(recording(src, sites, (s: Site) => sites.indexOf(s)));
    expect(out).toEqual(run(src).out);
    const of = (now: string) => { const { site } = found.find((m: Mistake) => m.now === now); return sites.findIndex((s: Site) => `${s.start}:${s.end}` === site); };
    expect(ran.has(of('a - 1'))).toBe(true);
    expect(ran.has(of('a >= 2'))).toBe(true);
    expect(ran.has(of('x - 1'))).toBe(true);
    const never = 'function unused() { return 1 < 2; } start(3);';
    const n = mistakes('src/a.ts', never);
    expect(run(`const start = () => {}; ${recording(never, n.sites, (s: Site) => s.start)}`).ran.has(20)).toBe(false);
  });
});

describe('planting several at once', () => {
  it('never puts two in the same piece of code, and leaves none out', () => {
    const at = (start: number, end: number, file = 'a') => ({ file, start, end });
    const list = [at(0, 9), at(2, 3), at(9, 12), at(20, 21), at(0, 9, 'b'), at(30, 31)];
    expect(together(list, 3)).toEqual([[list[0], list[3], list[4]], [list[1], list[2], list[5]]]);
    expect(together([], 3)).toEqual([]);
  });
});

describe('the report', () => {
  const gap = { file: 'src/a.ts', start: 1, site: '0:9', siteLine: 1, siteText: 'if (a) b();', line: 2, was: 'a > 1', now: 'a >= 1', kind: 'boundary', tests: 3 };
  const of = (gaps: object[], more = {}) => report([{ since: 'abcdef1234', at: 'f', planted: 9, caught: 9 - gaps.length, untried: 0, gaps, ...more }, { since: 'abcdef1234', at: 'f', planted: 1, caught: 1, untried: 0, gaps: [] }]) as string[];
  const text = (...x: Parameters<typeof of>) => of(...x).join('\n\n');
  it('is empty when the tests noticed everything', () => expect(of([])).toEqual([]));
  it('adds up the machines, puts what no test runs first and folds the small ones away', () => {
    const said = text([gap, { ...gap, kind: 'condition', was: 'a `b`', now: 'false' }, { ...gap, tests: 0 }, { ...gap, tests: 0, start: 5 }]);
    expect(said).toContain('10 small mistakes were planted');
    expect(said).toContain('noticed 6 of them');
    expect(said).toContain('Code no test runs (1)'); // one place, whatever number of mistakes were for it
    expect(said).toContain('`` a `b` `` became `false`');
    expect(said.indexOf('no test noticed (1)')).toBeLessThan(said.indexOf('<details>'));
    expect(said.indexOf('`a > 1` became `a >= 1`')).toBeGreaterThan(said.indexOf('<details>'));
  });
  it('puts everything one piece of code was changed to on one line', () => {
    expect(text([gap, { ...gap, now: 'b' }, { ...gap, line: 7 }])).toContain('`a > 1` became `a >= 1` or `b`\n- [line 7]');
  });
  it('says when time ran out before anything else, even with no gaps', () => {
    expect(text([], { untried: 4 })).toContain('4 more were not tried');
    const [first] = of([gap], { untried: 4 });
    expect(first.indexOf('4 more were not tried')).toBeLessThan(first.indexOf('\n'));
    expect(text([gap])).not.toContain('not tried');
  });
  it('goes on in further parts where it is too long for an issue, each with whole lines and its folded part closed', () => {
    const many = Array.from({ length: 3000 }, (_, n) => ({ ...gap, start: n, line: n, kind: n < 900 ? 'condition' : 'boundary' })), parts = of(many);
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) {
      expect(p.length).toBeLessThan(60000);
      expect(p.split('<details>')).toHaveLength(p.split('</details>').length);
      expect(p.split('\n').filter((l) => l.startsWith('- ')).every((l) => /^- \[line \d+\]\(src\/a\.ts:\d+\): `a > 1` became `a >= 1`$/.test(l))).toBe(true);
    }
    expect(parts.slice(0, -1).every((p) => p.endsWith('The list goes on in the next comment.'))).toBe(true);
    expect(parts.join('\n').match(/\[line \d+\]/g)).toEqual(many.map((g) => `[line ${g.line}]`)); // each once, in order
    expect(parts.at(-1)).toContain('then close this issue');
  });
});
