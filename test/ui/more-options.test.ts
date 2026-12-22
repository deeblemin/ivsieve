// @vitest-environment jsdom
/** A spread's rarely used settings sit under "More options", whose closed label says what they're set to. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';

const more = () => $<HTMLDetailsElement>('details[data-more="0-0"]');
const field = (k: string) => $<HTMLInputElement>(`[data-t="0"][data-r="0"][data-k="${k}"]`);
beforeAll(async () => { await boot(); }, 60_000);

describe('more options on a spread', () => {
  it('starts closed, and its label says what is set', async () => {
    await settle();
    expect(more().open).toBe(false);
    expect(more().querySelector('summary')!.textContent).toBe('More options: up to level 51 with best buddy');
    expect(more().contains(field('cpMin'))).toBe(true);
    expect(more().contains(field('topAtkMin'))).toBe(true);
    expect(more().contains(field('topN'))).toBe(false);
  });
  it('updates the label as the fields inside change', async () => {
    type(field('cpMin'), '1490');
    await settle();
    expect(more().querySelector('summary')!.textContent).toBe('More options: up to level 51 with best buddy, min CP 1490');
    type(field('cpMin'), '');
    await settle();
  });
  it('opens by itself when a field inside it cannot be read, and stays open after a redraw', async () => {
    type(field('cpMin'), 'abc');
    await settle();
    expect(more().open).toBe(true);
    expect(field('cpMin').getAttribute('aria-invalid')).toBe('true');
    $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click(); // redraws the cards
    await settle();
    expect(more().open).toBe(true);
    type(field('cpMin'), '');
    await settle();
  });
});
