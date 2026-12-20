// @vitest-environment jsdom
/** "Also cover its earlier evolutions" covers what the target evolves from, never later evolutions. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'shelgon', family: true, rules: [rule('great')] }, { species: 'bagon', family: true, rules: [rule('great')] }] })}`);
}, 60_000);

describe('earlier evolutions', () => {
  it('says what a target covers and what it leaves alone', () => {
    expect($('[data-fam="0"]').textContent).toBe("Also covers Bagon: it keeps its IVs when it evolves. Not Salamence: an evolved Pokémon can't go back.");
    expect($('[data-fam="1"]').textContent).toBe("Bagon doesn't evolve from anything. Not Shelgon or Salamence: an evolved Pokémon can't go back.");
  });
  it('never selects a later evolution', () => {
    const text = pieces().join('\n');
    expect(text).toMatch(/\b371\b/);
    expect(text).not.toMatch(/\b373\b/);
  });
});
