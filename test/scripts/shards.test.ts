import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { split } from '../shards';

const files = readdirSync('test', { recursive: true }).map((f) => `/repo/test/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith('.test.ts'));

describe('the split of the tests across CI machines', () => {
  it('runs every file exactly once, however many machines there are', () => {
    expect(files.length).toBeGreaterThan(100);
    for (const n of [1, 2, 4, 7]) {
      const groups = split(files, n);
      expect(groups).toHaveLength(n);
      expect(groups.flat().sort()).toEqual([...files].sort());
    }
  });
  it('does not depend on the order the files are found in, which can differ between machines', () => {
    expect(split([...files].reverse(), 4)).toEqual(split(files, 4));
  });
  it('lists only files that exist', () => {
    const listed = [...readFileSync('test/shards.ts', 'utf8').matchAll(/^ {2}'([\w/-]+)': \d+,$/gm)].map((m) => m[1]);
    expect(listed.length).toBeGreaterThan(10);
    expect(listed.filter((f) => !existsSync(`test/${f}.test.ts`))).toEqual([]);
  });
});
