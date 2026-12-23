// @vitest-environment jsdom
/** The species box never changes the species by surprise, and never loses what the player types. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';

beforeAll(async () => { await boot(); }, 60_000);
const sp = (i = 0) => $<HTMLInputElement>(`#sp-${i}`);
const enter = (el: HTMLElement) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
const title = (i = 0) => $(`.card[data-i="${i}"] h3`).textContent;

describe('Enter', () => {
  it('picks nothing when only loose matches are listed, and says so', async () => {
    type(sp(), 'dgltt');
    enter(sp());
    await settle();
    expect(title()).toBe('Azumarill');
    expect($('#shint-0').textContent).toContain('No close match for "dgltt"');
    expect($$('#sl-0 [aria-selected="true"]')).toHaveLength(0);
  });
  it('picks a close match', async () => {
    type(sp(), 'Ditto');
    enter(sp());
    await settle();
    expect(title()).toBe('Ditto');
  });
});

describe('an emptied box', () => {
  it('keeps the species, puts its name back and says so', async () => {
    sp().focus();
    type(sp(), '');
    sp().blur();
    await settle();
    expect(sp().value).toBe('Ditto');
    expect($('#shint-0').textContent).toBe('Still sorting for Ditto.');
  });
});

describe('typing right after focusing', () => {
  it('keeps the first letter: what was typed is not selected for the next key to replace', async () => {
    sp().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    sp().value = 'S';
    sp().setSelectionRange(1, 1);
    await new Promise((r) => setTimeout(r, 20));
    expect([sp().selectionStart, sp().selectionEnd]).toEqual([1, 1]);
    type(sp(), 'Ditto');
    await settle();
  });
});

describe('a species already on the list', () => {
  it('is allowed, with a way to go to the other card', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    type(sp(1), 'Ditto');
    enter(sp(1));
    await settle();
    expect($('[data-i="1"] .twin').textContent).toContain('Ditto is already on your list.');
    expect($('[data-i="1"] .twin [data-goto="0"]')).not.toBeNull();
  });
});
