// @vitest-environment jsdom
/** The sweep's look at what the page says about its strings: the checks of advice.test.ts, on many more setups. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { boot } from '../ui/setup';
import { aboutEvolutions, aboutOtherSetups, aboutWhatStays } from '../integration/advice';

const LIMIT = 30 * 60_000;
it('what is said beside the strings is true of them', async () => {
  await boot();
  // Not the setups of advice.test.ts, and the same ones each time, so that a mistake found can be found again.
  const found = [...aboutEvolutions(2, 400), ...aboutOtherSetups(2, 600), ...aboutWhatStays(2, 300)];
  mkdirSync('sweep-report', { recursive: true });
  writeFileSync('sweep-report/advice.txt', found.map((f) => `- What the page says: ${f}\n`).join(''));
  expect(found).toEqual([]);
}, LIMIT);
