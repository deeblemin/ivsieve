// @vitest-environment jsdom
/** What a player may not expect the strings to take is said where they copy them, each with one tap to change it. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type, pause } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { MARK_MS } from '../../src/app/copies';

const target = (species: string) => ({ species, family: true, rules: [rule('great')] });
beforeAll(async () => {
  Object.assign(navigator, { clipboard: { writeText: async () => {} } });
  await boot(`#s=${encodeState({ ...example(), targets: [target('vaporeon')] })}`);
  await settle();
});

describe('beside the strings', () => {
  it('names the later evolutions that are not protected, and adds them all', async () => {
    const warn = $$('#result .warn').find((p) => /^Eevee's best for/.test(p.textContent!))!;
    expect(warn.textContent).toMatch(/its 7 other evolutions aren't protected/);
    warn.querySelector('button')!.click();
    await settle();
    expect($('#result').textContent).not.toContain("Eevee's best for");
    expect($('#result .each summary').textContent).toMatch(/^Left to check, by species: /);
    expect($$('#result .each li').length).toBeGreaterThan(5);
  });
  const keep = (term: string) => $<HTMLInputElement>(`#keep [data-guard-on^="${term}"]`);
  const days = async () => { $<HTMLButtonElement>('#before [data-days]').click(); await settle(); };
  it('says the ages they cover, and changes it there', async () => {
    expect($('#before .age p').textContent).toBe('Pokémon of any age.');
    await days();
    expect(pieces().every((p) => p.includes('age0-2'))).toBe(true);
    expect($('#before .age p').textContent).toBe('Only Pokémon caught in the last 3 days.');
    await days();
    expect(pieces().some((p) => p.includes('age'))).toBe(false);
  });
  it('counts a protection typed by hand as one', async () => {
    const said = () => $('#result').textContent!, own = $<HTMLInputElement>('#o-extra');
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), false); await settle();
    expect(said()).toContain('Not protected in this setup: Shiny');
    expect(said()).toContain('Not kept: traded');
    type(own, '!Shiny&!traded'); await settle();
    expect(pieces().every((p) => /!shiny/i.test(p) && p.includes('!traded'))).toBe(true);
    expect(said()).not.toContain('Not protected in this setup');
    expect(said()).not.toContain('Not kept: traded');
    expect($('#result .keeps').textContent).toMatch(/leave out \(!Shiny and !traded\)/);
    expect($('#result .keeps').textContent!.split("What isn't protected")[1]).not.toContain('traded');
    type(own, ''); tick($<HTMLInputElement>('[data-guard="!shiny"]'), true); await settle();
  });
  it('only says what is kept, in step with the choices under What to keep, and leads there', async () => {
    const said = () => $('#before').textContent!;
    expect($('#before input')).toBeNull();
    expect(said()).toContain('Not kept: traded');
    for (const term of ['!traded', 'cp']) { tick(keep(term), true); await settle(); }
    expect(pieces().every((p) => p.includes('!traded') && p.includes('cp-1449,cp1501-2449,cp2501-'))).toBe(true);
    expect(said()).toMatch(/Always kept: traded, near the Great or Ultra League CP cap \(1,450–1,500 or 2,450–2,500\), shiny, shadow, costume, Dynamax and/);
    expect(said()).not.toContain('Not kept: traded');
    expect($('#keep').textContent).toContain('just happened to be caught there');
    for (const term of ['!traded', 'cp']) { tick(keep(term), false); await settle(); }
    expect(said()).toContain('Not kept: traded');
    $('#go-keep').click();
    expect($<HTMLDetailsElement>('.guards-box').open).toBe(true);
  });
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
  });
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
  });
});

describe('strings copied earlier', () => {
  it('says when what they keep has changed since, and only then', async () => {
    await settle();
    $<HTMLButtonElement>('[data-copy]').click();
    await pause(50);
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
  });
  it('are not marked as copied for good', async () => {
    $<HTMLButtonElement>('[data-copy]').click();
    await pause(50);
    expect($('[data-copy].done')).not.toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + MARK_MS + 1);
    type($<HTMLInputElement>('#o-days'), '6'); await settle();
    type($<HTMLInputElement>('#o-days'), '5'); await settle();
    expect($('[data-copy].done')).toBeNull();
    vi.restoreAllMocks();
  });
});
