// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { MAX_LINK, encodeState, example, rule, type State } from '../../src/app/state';

/** Allowed settings, but far too many of them for a link: long extra terms, many switched-off protections and word fixes. */
function huge(): State {
  const st = example();
  st.extraGuards = Array.from({ length: 50 }, (_, i) => `!#tag${i}`).join('&').slice(0, 500);
  st.guardsOff = Array.from({ length: 40 }, (_, i) => `!unused-protection-number-${i}-`.padEnd(80, 'x'));
  // Species the page doesn't know (so nothing slow is computed), each with many spreads of long but valid limits.
  const big = { mode: 'stats' as const, cpMin: '999999999999', atkMin: '1', defMin: '1', hpMin: '1', productMin: '1', bulkMin: '1' };
  st.targets.push(...Array.from({ length: 10 }, (_, i) => ({ species: `unknown-species-${i}`.padEnd(60, 'x'), family: false, rules: Array.from({ length: 6 }, () => ({ ...rule('ultra'), ...big })) })));
  return st;
}
let clip: string[];

beforeAll(async () => { ({ clip } = await boot(`?s=${encodeState(huge())}`)); }, 60_000);

describe('a setup too large for a link', () => {
  it('is really over the limit', () => { expect(encodeState(huge()).length).toBeGreaterThan(MAX_LINK); });
  it('keeps a plain address once saved, so a reload never sends a too-long address', async () => {
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    expect(location.search).toBe('');
    expect(JSON.parse(localStorage.getItem('ivsieve-setups')!).setups[0].state.extraGuards).toContain('!#tag49');
  });
  it('says it is too large instead of copying a link', async () => {
    ($('#o-toggle') as HTMLElement | null)?.click();
    const share = $<HTMLButtonElement>('#share');
    share.click();
    await settle();
    expect(share.textContent).toBe('Too large to share as a link');
    expect($('#announce').textContent).toMatch(/too large to share/i);
    expect(clip).toEqual([]);
  });
});
