// @vitest-environment jsdom
/**
 * Every button that copies does so in the tap itself, before anything on the page changes. On an Android phone, one that first drew
 * the page again and then clicked another button left the clipboard as it was. No browser on a computer does, so what the
 * browser tests read from the clipboard was right: this looks at how the copy is made instead.
 */
import { beforeAll, expect, it, vi } from 'vitest';
import { boot, flush, settle } from './setup';

beforeAll(async () => { await boot('', false); await settle(); }, 60_000);

it('every copy button copies before the page changes', async () => {
  let clicks = 0, before = '', focus: Element | null = null;
  const seen: string[] = [];
  const look = () => document.body.innerHTML;
  window.addEventListener('click', () => { clicks++; }, true);
  vi.mocked(navigator.clipboard.writeText).mockImplementation(async () => {
    expect(clicks, 'one tap, one click').toBe(1);
    expect(look() === before, 'the page is as it was tapped').toBe(true);
    expect(document.activeElement).toBe(focus);
    seen.push('copied');
  });
  const tap = async (selector: string, copies = true) => {
    const b = document.querySelector<HTMLButtonElement>(selector)!;
    expect(b, selector).not.toBeNull();
    b.focus();
    clicks = 0; before = look(); focus = b; seen.length = 0;
    b.click();
    await flush();
    expect(seen, selector).toEqual(copies ? ['copied'] : []);
  };
  await tap('[data-copy="0"]', false); // asks about the tags
  await tap('#tag-names [data-xcopy]');
  await tap('[data-tags-ok]');
  expect(document.querySelector('[data-copy="0"]')!.textContent).toBe('Copied ✓');
  await tap('[data-copy="0"]');
  for (const other of ['#result [data-xcopy="0"]', '#result [data-xcopy="1"]', '#copy-every-tag', '[data-canary]', '#share']) await tap(other);
});
