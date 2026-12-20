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
  // the device's game language, word answers and use-without-checking list, tampered with too
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'spanish', words: { shiny: P, [P]: 'x' }, chosen: true, fixes: { german: { hp: P }, [P]: { shiny: 'x' } } }));
  localStorage.setItem('ivsieve-words', JSON.stringify({ spanish: { shiny: { as: P, s: 'ok', bad: [P, 'x'] }, hp: { as: 'ps', s: P } }, [P]: {} }));
  localStorage.setItem('ivsieve-trust', JSON.stringify([P, 'german', { x: P }]));
  await boot(`#s=${encodeState(evil as never)}`);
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
  it('the word check, with tampered answers and settings on this device', async () => {
    ($('#words-open') as HTMLButtonElement).click();
    $$<HTMLDetailsElement>('#word-panel details').forEach((d) => (d.open = true));
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
    expect($$('#word-panel img, #word-panel script, #word-panel iframe')).toEqual([]);
    for (const el of $$('#word-panel *')) for (const a of [...el.attributes]) expect(a.name).not.toMatch(/^on/i);
    expect($('#word-panel [data-trust="off"]')).toBeNull(); // a planted "german" can't turn off checking for an unverified language
    for (const box of $$<HTMLInputElement>('#word-panel [data-word]')) expect(box.value).not.toContain('<'); // planted words are dropped on reading
  });
});
