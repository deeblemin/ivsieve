// @vitest-environment jsdom
/** Someone new follows a link shared in their language community: they start in that language, with its word fixes. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle } from './setup';
import { encodeState, example, type State } from '../../src/app/state';

const shared: State = { ...example(), lang: 'spanish', words: { shiny: 'brillante' } };

beforeAll(async () => { await boot(`?s=${encodeState(shared)}`); await settle(); }, 60_000);

describe("a newcomer opening a link in another language", () => {
  it("adopts the link's language and fixes as the device's, and says so", () => {
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    expect($('.shared-note').textContent).toMatch(/shiny as "brillante".*This is now your game language on this device/s);
    expect($('#link-lang')).toBeNull(); // nothing to choose between
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' }, chosen: true });
  });
});
