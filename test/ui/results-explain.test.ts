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
    expect($('#result').textContent).toContain('These and their earlier evolutions, except your keepers for each: Salamence (Great; Ultra top 50 by bulk) and Shelgon (Great).');
    expect($('#result').textContent).toContain('Always kept: shiny, shadow, costume, Dynamax and 18 more.');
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
  const listed = () => $<HTMLInputElement>('#keep [data-stars]');
  const kept = () => pieces().every((p) => p.includes('&!3*&!4*'));
  it('says they are not kept, until 3 stars or better is on under What to keep', async () => {
    expect($('#before').textContent).toContain('Not kept: traded, near the Great or Ultra League CP cap and 3 stars or better (for raids). Change what to keep');
    expect($('#before input')).toBeNull(); // chosen in one place only
    tick(listed(), true);
    await settle();
    expect(kept()).toBe(true);
    expect($('#before').textContent).toContain('Always kept: 3 stars or better, shiny, shadow, costume, Dynamax and');
    expect($('#before').textContent).toContain('Not kept: traded and near the Great or Ultra League CP cap. ');
    expect(extra().value).toBe(''); // a choice of its own, not something the player typed
    expect($('#result').textContent).not.toContain('Your own search terms');
    expect($('#result .keeps').textContent).toContain('3 stars or better');
    tick(listed(), false);
    await settle();
    expect(kept()).toBe(false);
    expect($('#before').textContent).toContain('for raids');
  });
  it('stays on, and out of the field, while other terms are typed', async () => {
    tick(listed(), true);
    type(extra(), '!hatched');
    await settle();
    expect(kept() && pieces().every((p) => p.includes('!hatched'))).toBe(true);
    expect(extra().value).toBe('!hatched');
    expect($('#result').textContent).toContain('Your own search terms (!hatched) are added as you typed them');
    expect($('#result .keeps').textContent).toMatch(/Everything that stays.*Hundos, functional hundos and nundos.*Anything your own search terms leave out \(!hatched\).*What isn't protected/s);
    tick(listed(), false);
    await settle();
    expect(kept()).toBe(false);
    expect(pieces().every((p) => p.includes('!hatched'))).toBe(true);
    type(extra(), '!3*&!4*'); // typed by hand, as before the checkbox: the same setting
    await settle();
    expect(listed().checked && kept()).toBe(true);
    tick(listed(), false);
    await settle();
    expect(extra().value).toBe('');
    expect(kept()).toBe(false);
  }, 60_000);
  it('takes no room from the player\'s own terms, however long they are', async () => {
    type(extra(), `!${'a'.repeat(499)}`);
    await settle();
    tick(listed(), true);
    await settle();
    expect(listed().checked && kept()).toBe(true);
    expect(extra().value).toHaveLength(500);
    tick(listed(), false);
    type(extra(), '');
    await settle();
  });
});

describe('looking before transferring', () => {
  it('shows what will go, before the step that transfers it', () => {
    const steps = [...document.querySelectorAll('.review li')].map((x) => x.textContent!);
    expect(steps[0]).toMatch(/Rename any other tag that starts with “sieve”/); // "#sieve" finds it too (device test, Dec 2026)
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
