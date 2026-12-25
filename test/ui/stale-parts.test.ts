// @vitest-environment jsdom
/** After any change, the page must read as if it had just been opened with those settings: nothing left over from before. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, tick, type } from './setup';

const sp = (i = 0) => $<HTMLInputElement>(`#sp-${i}`);
const click = async (s: string) => { $<HTMLButtonElement>(s).click(); await settle(); };
/** What a visit adds to the page, which opening a setup again rightly doesn't bring back. */
const VISIT_ONLY = '.suggest, .field-err, .example-note, [data-shint], [data-ivout], [data-klist]';
/** What the settings part of the page says, element by element. */
const reads = () => $$('#targets *, #session *, #keep *, #opts *').filter((x) => !x.closest(VISIT_ONLY)).map((x) => {
  const own = [...x.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue!.trim()).join('');
  const field = x as HTMLInputElement;
  const value = x.matches('select, input') ? (field.type === 'checkbox' ? String(field.checked) : field.value) : '';
  return `${x.tagName}.${x.className} ${own} ${value}${field.disabled ? ' off' : ''}${x.closest('[hidden]') ? ' hidden' : ''}`;
});

beforeAll(async () => { await boot(); }, 60_000);

describe('the page after a change', () => {
  it('names the new species everywhere, with the right choices for it', async () => {
    type(sp(), 'Registeel');
    await settle();
    expect($('.ivcheck summary').textContent).toBe("Check one Registeel's IVs");
    expect($('[data-k="family"]')).toBeNull(); // nothing evolves into it
    type(sp(), 'Azumarill');
    await settle();
    expect($('.ivcheck summary').textContent).toBe("Check one Azumarill's IVs");
    expect($('[data-k="family"]')).not.toBeNull();
  });

  it('reads the same as when drawn from scratch, after every kind of change', async () => {
    const set = (s: string, v: string) => async () => { type($<HTMLInputElement>(s), v); await settle(); };
    const check = (s: string, on: boolean) => async () => { tick($(s), on); await settle(); };
    const steps: (() => Promise<void>)[] = [
      () => click('#setup-save'), // two setups from here on, so one can be opened again
      set('#sp-0', 'Machamp'),
      check('[data-k="family"]', false),
      set('[data-k="mode"]', 'stats'),
      set('[data-k="cpMin"]', '1400'),
      () => click('[data-addrule="0"][data-league="ultra"]'),
      () => click('#add'),
      set('#sp-1', 'Umbreon'),
      check('[data-guard="!shadow"]', false),
      set('#o-days', '3'),
      check('#o-fresh', true),
      set('#o-extra', '!traded'),
      set('#o-prefer', 'left'),
      () => click('[data-delrule="0-0"]'),
      () => click('[data-del="0"]'),
      () => click('#undo'),
      () => click('#reset'),
    ];
    for (const [i, step] of steps.entries()) {
      await step();
      for (const t of $$('[data-toggle][aria-expanded="false"]')) t.click();
      const kept = reads();
      type($<HTMLSelectElement>('#setup-pick'), $<HTMLSelectElement>('#setup-pick').value); // opened again: drawn from scratch
      await settle();
      for (const t of $$('[data-toggle][aria-expanded="false"]')) t.click();
      expect(reads(), `step ${i}`).toEqual(kept);
    }
  }, 180_000);

  it('keeps an entry it cannot use, with its error, whatever else changes, and drops it with the setup', async () => {
    type($<HTMLInputElement>('#o-extra'), '!traded&!"best"');
    await settle();
    await click('#add');
    tick($('[data-guard="!lucky"]'), false);
    await settle();
    expect($<HTMLInputElement>('#o-extra').value).toBe('!traded&!"best"');
    const pick = $<HTMLSelectElement>('#setup-pick');
    type(pick, $$<HTMLOptionElement>('#setup-pick option').find((o) => o.value !== pick.value)!.value);
    await settle();
    expect($<HTMLInputElement>('#o-extra').value).not.toContain('best');
    expect($$('.piece').length).toBeGreaterThan(0);
  });
});

describe('buttons that say something for a moment', () => {
  it('get their own words back, however often they are pressed', async () => {
    const b = () => $<HTMLButtonElement>('[data-copy="0"]'), own = b().textContent;
    b().click(); await new Promise((r) => setTimeout(r, 200)); b().click();
    await new Promise((r) => setTimeout(r, 1800));
    expect(b().textContent).toBe(own);
    expect($('#piece-0 .phead').textContent).toContain('copied ✓'); // the lasting mark
    type($<HTMLInputElement>('[data-k="topN"]'), '50');
    await settle();
    expect(b().textContent).toBe(own);
    expect($('#piece-0 .phead').textContent).not.toContain('copied'); // another string now
  });
  it('never says it is still working once the strings are there', async () => {
    const box = () => $<HTMLInputElement>('[data-k="topN"]');
    for (const v of ['41', '42', '41']) {
      type(box(), v);
      await settle();
      expect($('#status').textContent).toBe('');
    }
  });
});
