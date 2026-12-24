// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { decodeState, encodeState, example, rule, type State } from '../../src/app/state';
import { longLink } from '../../src/app/zip';

/** Allowed settings, and a lot of them: long extra terms, many switched-off protections and spreads. */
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

beforeAll(async () => { ({ clip } = await boot(`#s=${encodeState(huge())}`)); }, 60_000);

// The settings sit after "#", which never goes to the server, so no address is too long for it.
describe('a very large setup', () => {
  it('is long for a link', () => { expect(encodeState(huge()).length).toBeGreaterThan(8000); });
  it('stays in the address as it changes', async () => {
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    expect(location.search).toBe('');
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).extraGuards).toContain('!#tag49');
  });
  it('can still be shared as a link', async () => {
    ($('#o-toggle') as HTMLElement | null)?.click();
    // The short form is ready a few milliseconds after a change is saved.
    for (let i = 0; i < 200 && !clip.at(-1)?.includes('#z='); i++) { $<HTMLButtonElement>('#share').click(); await new Promise((r) => setTimeout(r, 5)); }
    expect(clip.at(-1)).toMatch(/#z=\d+\./);
    expect(clip.at(-1)!.length).toBeLessThan(2000); // one Discord message
    expect(decodeState(longLink(clip.at(-1)!.split('#z=')[1])).extraGuards).toContain('!#tag49');
  });
});
