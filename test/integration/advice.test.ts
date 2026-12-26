// @vitest-environment jsdom
/** What the page says about its strings, held against what they do: a few random setups here, many in the sweep (see advice.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { boot } from '../ui/setup';
import { aboutEvolutions, aboutNames, aboutOtherSetups, aboutWhatStays, untried } from './advice';
import { SLOW } from './random';

beforeAll(() => boot(), SLOW);

describe('what is said beside the strings is true of them', () => {
  it('about other evolutions', () => { expect(aboutEvolutions(1, 40)).toEqual([]); }, SLOW);
  it('about the keepers of another setup, and how to protect them', () => { expect(aboutOtherSetups(1, 40)).toEqual([]); }, SLOW);
  it('about what stays', () => { expect(aboutWhatStays(1, 40)).toEqual([]); }, SLOW);
  it('about which Pokémon can become which', () => { expect(aboutNames()).toEqual([]); }, SLOW);
  it('with a Pokémon to try every protection on', () => { expect(untried()).toEqual([]); });
});
