// @vitest-environment jsdom
/** What the species box makes of what is typed, and where the focus goes when the note at the bottom closes. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, boot, flush, pieces, settle, type, until } from './setup';

beforeAll(async () => { localStorage.clear(); sessionStorage.clear(); await boot(); }, 60_000);

describe('the species box', () => {
  const box = () => $<HTMLInputElement>('#sp-0'), note = () => $('#shint-0').textContent!, set = async (v: string) => { type(box(), v); await flush(); };
  it('says what it makes of what was typed', async () => {
    await set('azumarill, medicham');
    expect(note()).toBe('One species at a time: pick the first, then use “Add another species” for the next.');
    await set('qx');
    expect(note()).toMatch(/^Nothing matches "qx"\. Check the spelling/);
  });
  it('offers the language of the phone only where that could be why nothing matched', async () => {
    const lang = vi.spyOn(navigator, 'language', 'get');
    try {
      for (const [l, typed, has] of [['de-DE', 'zzqx', true], ['en-US', 'zzqx', false], ['de-DE', 'azumarill, medicham', false]] as const) {
        lang.mockReturnValue(l);
        await set('');
        await set(typed);
        expect(!!$('#shint-0 [data-use-lang]'), `${l} ${typed}`).toBe(has);
      }
    } finally { lang.mockRestore(); }
    await set('Azumarill');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  });
});

it('the note at the bottom takes the focus for its Undo, and gives it back when it closes', async () => {
  $('#add').click();
  await settle();
  type($<HTMLInputElement>('#sp-1'), 'Medicham');
  await settle();
  const del = $('[data-del="1"]');
  del.focus(); del.click();
  await until(() => !$('#toast').hidden);
  expect(document.activeElement!.id).toBe('undo');
  $('#undo-close').click();
  expect($('#toast').hidden).toBe(true);
  expect(document.activeElement!.id).toBe('targets'); // the button that led to it went with its card, so the list has it
});
