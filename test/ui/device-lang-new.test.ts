// @vitest-environment jsdom
/** Someone new follows a link shared in their language community: they start in that language, with its word fixes. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle } from './setup';
import { encodeState, example, type State } from '../../src/app/state';

const shared: State = { ...example(), lang: 'spanish', words: { shiny: 'brillante' } };

beforeAll(async () => { await boot(`#s=${encodeState(shared)}`); await settle(); }, 60_000);

describe("a newcomer opening a link in another language", () => {
  it("adopts the link's language and fixes as the device's, and says so", () => {
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    expect($('.shared-note').textContent).toMatch(/Your game language is now Español.*shiny as "brillante"/s);
    expect($('#link-lang').textContent).toBe('My game is in English'); // the phone's own language, one tap away
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' }, chosen: true });
  });
  it("switches to the phone's language in one tap", async () => {
    $('#link-lang').click();
    await settle();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('english');
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'english', words: {}, chosen: true });
    expect($('#link-lang').textContent).toBe('Switch my game language to Español (España)');
    expect($$('.piece').length).toBeGreaterThan(0);
  });
});
