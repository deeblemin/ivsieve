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
    expect(warn.textContent).toMatch(/Jolteon.*Umbreon.*aren't protected/);
    warn.querySelector('button')!.click();
    await settle();
    expect($('#result').textContent).not.toContain("Eevee's best for");
    expect($('#result .each summary').textContent).toMatch(/^Left to check, by species: /);
    expect($$('#result .each li').length).toBeGreaterThan(5);
  }, 60_000);
  it('says old and traded ones are included, and limits the days or keeps traded ones in a tap', async () => {
    expect($('#before').textContent).toContain('Pokémon of any age, traded ones too');
    $<HTMLButtonElement>('#before [data-turn-on="!traded"]').click();
    await settle();
    expect(pieces().every((p) => p.includes('!traded'))).toBe(true);
    expect($<HTMLInputElement>('[data-guard-on="!traded"]').checked).toBe(true);
    $<HTMLButtonElement>('#before [data-days]').click();
    await settle();
    expect(pieces().every((p) => p.includes('age0-2'))).toBe(true);
  }, 60_000);
  it('keeps ones already built for a league', async () => {
    $$<HTMLButtonElement>('#before [data-turn-on]').find((b) => b.dataset.turnOn!.startsWith('cp'))!.click();
    await settle();
    expect(pieces().every((p) => p.includes('cp-1449,cp1501-2449,cp2501-'))).toBe(true);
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
  it('are found by the species typed after "shadow"', () => {
    type($<HTMLInputElement>('#sp-0'), 'shadow feral');
    expect($('#sp-0').closest('.card')!.querySelector('[data-shint]')!.textContent).toContain('Which catches are you sorting?');
    expect($('[data-pick]').textContent).toContain('Feraligatr');
    type($<HTMLInputElement>('#sp-0'), 'Vaporeon');
  });
});

describe('strings copied earlier', () => {
  it('says when they have changed since', async () => {
    await settle();
    $<HTMLButtonElement>('[data-copy]').click();
    await new Promise((r) => setTimeout(r, 50));
    expect($('.piece .copy.done, .piece.done, [data-copy].done')).not.toBeNull();
    expect($('#changed-copy')?.textContent).toBeUndefined();
    type($<HTMLInputElement>('#o-days'), '5');
    await settle();
    expect($('#changed-copy').textContent).toContain('These strings changed since you copied them');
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
