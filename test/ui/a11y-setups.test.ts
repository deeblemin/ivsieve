// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import axe from 'axe-core';
import { $, boot, settle } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';

beforeAll(async () => {
  const s = addSetup(fresh(), { ...example(), targets: [{ species: 'lanturn', family: true, rules: [rule('great')] }] }, 'Lanturn').store;
  localStorage.setItem('ivsieve-setups', serialize(s));
  await boot(`?s=${encodeState({ ...example(), targets: [{ species: 'registeel', family: true, rules: [rule('ultra')] }] })}`);
}, 60_000);

async function audit() {
  document.querySelectorAll('details').forEach((d) => (d.open = true));
  const r = await axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    rules: { 'color-contrast': { enabled: false } },
  });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('accessibility of setups (axe)', () => {
  it('the shared-settings note', async () => {
    expect($('.shared-note')).not.toBeNull();
    expect(await audit()).toEqual([]);
  });
  it('the setup picker and its manage panel', async () => {
    ($('#shared-back') as HTMLButtonElement).click();
    await settle();
    expect($('#setup-pick')).not.toBeNull();
    expect(await audit()).toEqual([]);
  });
});
