// @vitest-environment jsdom
/** What a player may not expect the strings to take is said where they copy them, each with one tap to change it. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { MARK_MS } from '../../src/app/copies';

const target = (species: string) => ({ species, family: true, rules: [rule('great')] });
beforeAll(async () => {
  Object.assign(navigator, { clipboard: { writeText: async () => {} } });
  await boot(`#s=${encodeState({ ...example(), targets: [target('vaporeon')] })}`);
  await settle();
}, 60_000);

describe('beside the strings', () => {
  it('names the later evolutions that are not protected, and adds them all', async () => {
    const warn = $$('#result .warn').find((p) => /^Eevee's best for/.test(p.textContent!))!;
    expect(warn.textContent).toMatch(/its 7 other evolutions aren't protected/);
    warn.querySelector('button')!.click();
    await settle();
    expect($('#result').textContent).not.toContain("Eevee's best for");
    expect($('#result .each summary').textContent).toMatch(/^Left to check, by species: /);
    expect($$('#result .each li').length).toBeGreaterThan(5);
  }, 60_000);
  const keep = (term: string) => $<HTMLInputElement>(`#before [data-guard-on^="${term}"]`);
  const days = async () => { $<HTMLButtonElement>('#before [data-days]').click(); await settle(); };
  it('offers each choice on its own: making one leaves the others in place, and each can be taken back', async () => {
    const offered = () => $$('#before :is(input, [data-days])').length;
    const all = offered();
    // The line beside the age button speaks only of age: each checkbox says its own part, so no other choice can leave it stale.
    const agrees = () => {
      const recent = pieces().every((p) => p.includes('age0-2')), traded = pieces().every((p) => p.includes('!traded'));
      expect($('#before .age p').textContent).toBe(recent ? 'Only Pokémon caught in the last 3 days.' : 'Pokémon of any age.');
      expect(keep('!traded').checked).toBe(traded);
    };
    agrees();
    expect($('#before').textContent).toContain('Pokémon of any age');
    await days();
    expect(pieces().every((p) => p.includes('age0-2'))).toBe(true);
    agrees();
    expect(offered()).toBe(all);
    for (const term of ['!traded', 'cp']) {
      tick(keep(term), true);
      await settle();
      expect(offered()).toBe(all);
      agrees();
      expect(keep(term).checked).toBe(true);
      expect($<HTMLInputElement>(`#opts [data-guard-on^="${term}"]`).checked).toBe(true);
    }
    expect(pieces().every((p) => p.includes('!traded') && p.includes('cp-1449,cp1501-2449,cp2501-') && p.includes('age0-2'))).toBe(true);
    await days();
    expect(pieces().some((p) => p.includes('age'))).toBe(false);
    expect(keep('!traded').checked).toBe(true);
    agrees();
    tick(keep('!traded'), false);
    await settle();
    expect(pieces().some((p) => p.includes('!traded'))).toBe(false);
    agrees();
  }, 60_000);
});

describe('Shadow Pokémon', () => {
  it('are left out, sorted along, or sorted alone, in step with the protection', async () => {
    const pick = async (v: string) => { type($<HTMLSelectElement>('#o-shadows'), v); await settle(); };
    const has = (t: string) => pieces().every((p) => p.split('&').includes(t));
    expect(has('!shadow')).toBe(true);
    await pick('only');
    expect(has('shadow')).toBe(true);
    expect($<HTMLInputElement>('[data-guard="!shadow"]').checked).toBe(false);
    await pick('both');
    expect(pieces().some((p) => p.split('&').some((t) => /^!?shadow$/.test(t)))).toBe(false);
    await pick('only');
    tick($<HTMLInputElement>('[data-guard="!shadow"]'), true);
    await settle();
    expect(has('!shadow')).toBe(true);
    expect($<HTMLSelectElement>('#o-shadows').value).toBe('none');
  }, 60_000);
  it('typed with the species: finds it, and offers to sort them right there, also after leaving the box', async () => {
    const box = () => $<HTMLInputElement>('#sp-0'), hint = () => $('#shadow-0'), chosen = () => $$('#shadow-0 [aria-pressed=true]').map((b) => b.textContent);
    for (const typed of ['Shadow Azumarill', 'shadow azum']) {
      type(box(), typed);
      if (typed === 'shadow azum') $('[data-pick]').click();
      box().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await settle();
      expect(box().value).toBe('Azumarill');
      expect($('#shint-0').textContent).toBe(''); // no "isn't a species name"
      expect(chosen()).toEqual(['Leave out']);
    }
    hint().querySelector<HTMLButtonElement>('[data-shadows="only"]')!.click();
    await settle();
    expect(pieces().every((p) => p.split('&').includes('shadow'))).toBe(true);
    expect($<HTMLSelectElement>('#o-shadows').value).toBe('only');
    expect(chosen()).toEqual(['Only these']);
    expect($('#bar-text').textContent).toMatch(/^Shadow only · /);
    hint().querySelector<HTMLButtonElement>('[data-shadows="none"]')!.click(); // taken back where it was made
    await settle();
    expect($<HTMLSelectElement>('#o-shadows').value).toBe('none');
    type(box(), 'Vaporeon');
    await settle();
    expect(hint()).toBeNull();
  }, 60_000);
});

describe('strings copied earlier', () => {
  it('says when what they keep has changed since, and only then', async () => {
    await settle();
    $<HTMLButtonElement>('[data-copy]').click();
    await new Promise((r) => setTimeout(r, 50));
    expect($('.piece .copy.done, .piece.done, [data-copy].done')).not.toBeNull();
    expect($('#changed-copy')?.textContent).toBeUndefined();
    type($<HTMLInputElement>('#o-days'), '5');
    await settle();
    expect($('#changed-copy')).toBeNull();
    type($<HTMLInputElement>('[data-k="topN"]'), '60');
    await settle();
    expect($('#changed-copy').textContent).toContain('You changed what these strings keep since you copied them');
    $('#changes-seen').click();
    await settle();
    expect($('#changed-copy')).toBeNull();
  }, 60_000);
  it('are not marked as copied for good', async () => {
    $<HTMLButtonElement>('[data-copy]').click();
    await new Promise((r) => setTimeout(r, 50));
    expect($('[data-copy].done')).not.toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + MARK_MS + 1);
    type($<HTMLInputElement>('#o-days'), '6'); await settle();
    type($<HTMLInputElement>('#o-days'), '5'); await settle();
    expect($('[data-copy].done')).toBeNull();
    vi.restoreAllMocks();
  }, 60_000);
});
