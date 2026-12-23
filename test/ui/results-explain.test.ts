// @vitest-environment jsdom
/** The results say what the strings keep, what else stays, and any default protection that is off. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, type } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  const targets = [{ species: 'salamence', family: true, rules: [rule('great'), { ...rule('ultra'), topN: '50', rankBy: 'bulk' as const }] }, { species: 'shelgon', family: true, rules: [rule('great')] }];
  await boot(`#s=${encodeState({ ...example(), targets })}`);
}, 60_000);

describe('above the strings', () => {
  it('names the species and leagues they keep the best for, and what else stays', () => {
    expect($('#result').textContent).toContain("These select, to transfer, the ones that aren't among the best for Salamence (Great; Ultra top 50 by bulk) and Shelgon (Great).");
    expect($('#result').textContent).toContain('These stay: keepers, the ones left to check, and every Pokémon you protect (shiny, shadow, costume, Dynamax and 14 more).');
    expect($('#result .warn')?.textContent ?? '').not.toMatch(/Not protected/);
  });
  it('warns when a default protection is off', async () => {
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), false);
    await settle();
    expect($('#result').textContent).toContain('Not protected in this setup: Shiny.');
    tick($<HTMLInputElement>('[data-guard="!shiny"]'), true);
    await settle();
  });
});

describe('good raid Pokémon', () => {
  const extra = () => $<HTMLInputElement>('#o-extra');
  it('warns that a strong species is judged for PvP only, and keeps 3 stars and better in one tap', async () => {
    expect($('#raid').textContent).toContain('Do you raid with Salamence or Shelgon? Keepers are judged for Great League and Ultra League only');
    $('#raid-keep').click();
    await settle();
    expect(extra().value).toBe('!3*&!4*');
    expect(pieces().every((p) => p.includes('&!3*&!4*'))).toBe(true);
    expect($('#raid')).toBeNull();
    expect($('#result').textContent).toContain('Your own search terms (!3* and !4*) are added as you typed them, so check that they do what you want.');
  });
  it('asks once per species when only PvP matters', async () => {
    type(extra(), '');
    await settle();
    $('#raid-ok').click();
    expect($('#raid')).toBeNull();
    type(extra(), '!traded');
    await settle();
    expect($('#raid')).toBeNull();
    type(extra(), '');
    await settle();
  });
});

describe('looking before transferring', () => {
  it('shows what will go, before the step that transfers it', () => {
    const steps = [...document.querySelectorAll('.review li')].map((x) => x.textContent!);
    expect(steps[1]).toMatch(/look at what will go.*favorite it first/s);
    expect(steps[1]).toContain('#sieve');
    expect(steps[2]).toMatch(/then transfer/);
  });
});

describe('"None of them have been powered up"', () => {
  it('says why it is off without a day count, and comes back ticked when the days do', async () => {
    const label = () => $('#o-fresh').closest('label')!.textContent!.trim();
    expect(label()).toBe('None of them have been powered up (needs a day count above)');
    type($<HTMLInputElement>('#o-days'), '7');
    await settle();
    expect(label()).toBe('None of them have been powered up (sharper strings)');
    tick($<HTMLInputElement>('#o-fresh'), true);
    await settle();
    type($<HTMLInputElement>('#o-days'), '');
    await settle();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
    type($<HTMLInputElement>('#o-days'), '3');
    await settle();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
  });
});
