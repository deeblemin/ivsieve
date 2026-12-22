// @vitest-environment jsdom
/** The results say what the strings keep, what else stays, and any default protection that is off. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, tick, type } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  const targets = [{ species: 'salamence', family: true, rules: [rule('great'), { ...rule('ultra'), topN: '50', rankBy: 'bulk' as const }] }, { species: 'shelgon', family: true, rules: [rule('great')] }];
  await boot(`#s=${encodeState({ ...example(), targets })}`);
}, 60_000);

describe('above the strings', () => {
  it('names the species and leagues they keep the best for, and what else stays', () => {
    expect($('#result').textContent).toContain('Keeps the best for Salamence (Great, Ultra top 50 by bulk) and Shelgon (Great).');
    expect($('#result').textContent).toContain('Everything else stays: keepers, the ones left to check, and every Pokémon you protect (shiny, lucky, shadow and 12 more).');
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
