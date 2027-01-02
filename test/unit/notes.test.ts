// @vitest-environment jsdom
/** What the page says to a player who is typing or listening: the note under a field that can't be read, and announcements. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { announce, markField, UNFINISHED_MS } from '../../src/app/dom';

describe('a field that can not be read', () => {
  let a: HTMLInputElement, b: HTMLInputElement;
  const note = (el: HTMLElement) => { const n = el.closest('label')!.querySelector<HTMLElement>('.field-err'); return n && !n.hidden ? n.textContent : ''; };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.innerHTML = '<label>A<input></label><label>B<input></label>';
    document.body.append(grid);
    [a, b] = [...grid.querySelectorAll('input')];
    a.focus();
    return () => { vi.useRealTimers(); document.body.removeChild(grid); };
  });
  it('is marked at once, but explained only after a pause in typing', () => {
    expect(markField(a, 'Too big', true)).toBe(true);
    expect([a.getAttribute('aria-invalid'), note(a)]).toEqual(['true', '']);
    vi.advanceTimersByTime(UNFINISHED_MS - 1);
    markField(a, 'Much too big', true); // one more key: the pause starts over
    vi.advanceTimersByTime(UNFINISHED_MS - 1);
    expect(note(a)).toBe('');
    vi.advanceTimersByTime(1);
    expect(note(a)).toBe('Much too big');
    markField(a, 'Still too big', true); // the note is there already: it changes without a wait
    expect(note(a)).toBe('Still too big');
  });
  it('is explained when it is left', () => {
    markField(a, 'Too big', true);
    b.focus();
    expect(note(a)).toBe('Too big');
    vi.advanceTimersByTime(UNFINISHED_MS);
    expect(a.closest('label')!.querySelectorAll('.field-err')).toHaveLength(1);
  });
  it('is not explained once it can be read', () => {
    markField(a, 'Too big', true);
    expect(markField(a, null, true)).toBe(false);
    vi.advanceTimersByTime(UNFINISHED_MS * 2);
    b.focus();
    expect([a.getAttribute('aria-invalid'), note(a)]).toEqual(['false', '']);
  });
  it('is explained at once where nobody is typing in it', () => {
    markField(b, 'Too small', true);
    expect(note(b)).toBe('Too small');
    markField(a, 'Too big');
    expect(note(a)).toBe('Too big');
  });
});

describe('what screen readers are told', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); document.body.innerHTML = '<div id="announce"></div>'; return () => { vi.useRealTimers(); }; });
  it('stays long enough to be fetched, beside what came before, and then goes', () => {
    const box = document.getElementById('announce')!;
    announce('One'); announce(''); announce('Two');
    vi.advanceTimersByTime(60);
    expect([...box.children].map((x) => x.textContent)).toEqual(['One', 'Two']);
    vi.advanceTimersByTime(9_000);
    expect(box.children).toHaveLength(2);
    vi.advanceTimersByTime(1_100);
    expect(box.children).toHaveLength(0);
  });
  it('is said inside an open panel, which hides all behind it, in one place out of sight', () => {
    const panel = document.createElement('dialog');
    panel.setAttribute('open', '');
    document.body.append(panel);
    try {
      announce('In here'); announce('And this');
      vi.advanceTimersByTime(60);
      const said = [...panel.children];
      expect(said.map((x) => [x.className, x.getAttribute('aria-atomic')])).toEqual([['sr said', 'false']]);
      expect([...said[0].children].map((x) => x.textContent)).toEqual(['In here', 'And this']);
      expect(document.getElementById('announce')!.children).toHaveLength(0);
    } finally { document.body.removeChild(panel); }
  });
});
