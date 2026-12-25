/**
 * Keeps docs/code-guide.md in step with the code. It catches names that are gone, not explanations that have become wrong: if
 * a test here fails, reread the part of the guide it is about, rather than only changing the name.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, posix } from 'node:path';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, guardsFor } from '../../src/app/state';

const read = (p: string) => readFileSync(p, 'utf8');
const guide = read('docs/code-guide.md');
const code = [...new Set([...guide.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]))];
const filesIn = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).map((f) => posix.join(dir, f.replaceAll('\\', '/')));
const files = ['src', 'test', 'scripts', '.github'].flatMap(filesIn);
const sources = files.filter((f) => /^src\/.*\.ts$/.test(f) && !f.endsWith('.d.ts'));
const declares = (text: string, name: string) => new RegExp(`\\b(?:function|const|let) ${name}\\b`).test(text);

describe('the guide to the code', () => {
  it('links only to files that exist', () => {
    const links = [...guide.matchAll(/\]\(([^)#]+)[^)]*\)/g)].map((m) => m[1]).filter((l) => !/^https?:/.test(l));
    expect(links.length).toBeGreaterThan(5);
    expect(links.filter((l) => !existsSync(posix.join('docs', l)))).toEqual([]);
    expect(read('README.md')).toContain('(docs/code-guide.md)');
  });

  it('names only files, folders and commands that exist', () => {
    const named = code.flatMap((c) => c.split(' ')).filter((c) => /\.(ts|mjs|json|yml)$|\/$/.test(c));
    expect(named.length).toBeGreaterThan(20);
    expect(named.filter((f) => (f.includes('/') ? !existsSync(f) : !files.some((x) => basename(x) === f)))).toEqual([]);
    const scripts = Object.keys(JSON.parse(read('package.json')).scripts);
    const run = code.flatMap((c) => /^npm (?:run )?([\w:]+)$/.exec(c)?.[1] ?? []);
    expect(run.length).toBeGreaterThan(3);
    expect(run.filter((s) => !scripts.includes(s))).toEqual([]);
  });

  it('names only functions and values that exist, in the file it says', () => {
    const placed = [...guide.matchAll(/`(\w+)`\s+in\s+\[?`([\w/.-]+\.ts)`/g)].map((m) => [m[1], m[2]]);
    expect(placed.length).toBeGreaterThan(6);
    expect(placed.filter(([name, file]) => !declares(read(file), name))).toEqual([]);
    const all = sources.map(read).join('\n');
    const words = code.filter((c) => /^[a-z]\w*$/i.test(c) && !existsSync(c) && !existsSync(`test/${c}`) && c !== 'main'); // main: the branch
    expect(words.filter((w) => !declares(all, w))).toEqual([]);
  });

  it('shows a string as the site writes it', () => {
    const st = example(), { entries } = plan(st);
    const terms = optimize({ entries, guards: guardsFor(st), extraTerms: [], maxLen: st.maxLen, prefer: st.prefer })!.result.pieces.flatMap((p) => p.text.split('&'));
    const rows = [...guide.matchAll(/^\| `([^`]*(?:\d|!)[^`]*)` \|/gm)].map((m) => m[1]).filter((r) => !/[/.]/.test(r));
    expect(rows).toHaveLength(3);
    // The middle one ends with its bars: CP and HP terms may follow, and change with the data.
    expect(rows.filter((r) => !terms.some((t) => t === r || t.startsWith(`${r},`)))).toEqual([]);
  });

  it('covers every folder of the code and the tests', () => {
    const dirs = (d: string) => readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name);
    expect(dirs('src').filter((d) => !guide.includes(`\`src/${d}/\``))).toEqual([]);
    // fixtures: data for the tests. The sweep is named by its command.
    expect(dirs('test').filter((d) => !['fixtures', 'sweep'].includes(d) && !guide.includes(`\`${d}\``))).toEqual([]);
  });

  it('can say that every source file tells what it is for, near its top', () => {
    const silent = sources.filter((f) => {
      const body = read(f).replace(/^\/\/\/.*$/gm, '').replace(/^(?:import|export \{|export \*)[^;]*;.*$/gm, '').trimStart();
      return !/^\/[/*]/.test(body);
    });
    expect(silent).toEqual([]);
  });
});
