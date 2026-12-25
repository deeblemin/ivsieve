/** Page tests that wait a set time and then look pass here and fail on a busy machine, where the page may not have had its turn yet. */
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('page tests wait with pause, flush, settle or until, which hold on a busy machine', () => {
  const bare = readdirSync('test/ui').filter((f) => f.endsWith('.test.ts') && /new Promise[^\n]*=> setTimeout\((\w+), /.test(readFileSync(`test/ui/${f}`, 'utf8')));
  expect(bare, 'use the waits in test/ui/setup.ts instead of a bare setTimeout').toEqual([]);
});
