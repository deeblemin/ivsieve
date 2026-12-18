// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';

// Every text a link or saved data can carry, filled with markup that would run script or add elements if it were inserted as HTML.
const P = `"><img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script><a href="javascript:alert(1)">x</a>'`;
const evil = {
  ...example(),
  targets: [
    { species: P, family: true, rules: [{ ...rule('great'), topN: P, cpMin: P, atkMin: P, defMax: P, hpMin: P, productMin: P, league: P, mode: P, rankBy: P, maxLevel: P }] },
    { species: 'azumarill', family: true, rules: [{ ...rule('great'), mode: 'stats', atkMin: P, atkMax: P, defMin: P, hpMax: P, productMin: P }] },
  ],
  extraGuards: P, lang: 'spanish', words: { hp: P, shiny: P }, guardsOff: [P],
};

beforeAll(async () => {
  // a saved setup with a hostile name too (tampered storage)
  const s = addSetup(fresh(), example(), P).store;
  localStorage.setItem('ivsieve-setups', serialize(s));
  await boot(`?s=${encodeState(evil as never)}`);
  await settle();
}, 60_000);

function noInjectedMarkup() {
  expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  expect($$('#app img, #app script, #app iframe, #app object, #app embed')).toEqual([]);
  expect($$('#app a').filter((a) => /^\s*javascript:/i.test(a.getAttribute('href') ?? ''))).toEqual([]);
  for (const el of $$('#app *')) for (const a of [...el.attributes]) expect(a.name, `${el.tagName} ${a.name}`).not.toMatch(/^on/i);
}

describe('hostile links and saved data are shown as text, never as page content', () => {
  it('a shared link with markup in every field', () => {
    expect($('.shared-note')).not.toBeNull();
    noInjectedMarkup();
  });
  it('the language section and every setup control, opened', async () => {
    $$<HTMLDetailsElement>('details').forEach((d) => (d.open = true));
    ($('#shared-back') as HTMLButtonElement).click();
    await settle();
    $$<HTMLDetailsElement>('details').forEach((d) => (d.open = true));
    noInjectedMarkup();
    expect($$<HTMLOptionElement>('#setup-pick option').map((o) => o.textContent)).toContain(P.slice(0, 40).trim());
  });
});
