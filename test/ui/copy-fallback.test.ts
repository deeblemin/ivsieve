// @vitest-environment jsdom
/** When the async clipboard refuses, the selection copy still works and leaves keyboard focus on the button pressed. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, boot, settle } from './setup';

beforeAll(async () => { await boot(); await settle(); }, 60_000);

describe('fallback copy', () => {
  it('copies through a selection and gives focus back to the copy button', async () => {
    const writeText = vi.fn(async () => { throw new Error('denied'); });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    let copied = '';
    (document as unknown as { execCommand: (c: string) => boolean }).execCommand = vi.fn(() => {
      copied = document.querySelector<HTMLTextAreaElement>('textarea[readonly]')!.value;
      (document.querySelector('textarea[readonly]') as HTMLTextAreaElement).focus(); // as selecting does in a browser
      return true;
    });
    const btn = $<HTMLButtonElement>('[data-copy="0"]');
    btn.focus();
    btn.click();
    await vi.waitFor(() => expect(copied).not.toBe(''));
    expect(copied).toBe($('#p-0').textContent);
    expect(document.activeElement).toBe(btn);
    expect(document.querySelector('textarea[readonly]')).toBeNull();
    expect(btn.textContent).toMatch(/✓/);
  });
});
