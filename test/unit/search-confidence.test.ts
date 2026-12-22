/** Enter in the species box picks only a close match; looser ones are offered without being chosen. */
import { describe, expect, it } from 'vitest';
import { CONFIDENT, searchScored } from '../../src/app/plan';

const top = (q: string) => searchScored(q)[0];
describe('how sure a match is', () => {
  it.each([
    ['Umbreon', 'umbreon'], ['umbr', 'umbreon'], ['ditto', 'ditto'], ['132', 'ditto'], ['Shedinja', 'shedinja'],
    ['Azumaril', 'azumarill'], ['mime', 'mime_jr'],
  ])('%j is a close match for %s', (q, id) => {
    expect(top(q).s.id).toBe(id);
    expect(top(q).score).toBeLessThanOrEqual(CONFIDENT);
  });
  it.each(['dgltt', 'pkcu'])('%j only has loose matches, so nothing is picked on Enter', (q) => {
    expect(searchScored(q).length).toBeGreaterThan(0);
    expect(top(q).score).toBeGreaterThan(CONFIDENT);
  });
});
