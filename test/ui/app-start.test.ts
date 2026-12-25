// @vitest-environment jsdom
/** The main page on first load, and copying. (each file starts from a fresh page, so the files can run in parallel). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { verify, compile, ALL_LEVELS } from '../../src/engine';
import { mon } from '../helpers';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';
import { longLink } from '../../src/app/zip';

let clip: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => { ({ clip } = await boot()); }, 60_000);

/** Independently re-check what is on screen against the state saved in the URL. */
function recheck(levels: readonly number[] = ALL_LEVELS) {
  const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
  const { entries } = plan(st);
  const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  const v = verify(entries, pieces().map((text) => ({ text, note: '' })), dexInfo, levels, user);
  expect(v.failures).toEqual([]);
  return st;
}

describe('first load', () => {
  it('shows the example species and its strings', () => {
    expect($('.card h3').textContent).toBe('Azumarill');
    expect($$('.rule')).toHaveLength(1);
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great League']);
    expect($('[data-delrule]')).toBeNull(); // the only spread can't be removed
    expect(pieces().length).toBeGreaterThan(0);
    expect($('.checked').textContent).toMatch(/No keeper IV matches any string, at any level from 1 to 51/);
    expect($('.facts').textContent).toMatch(/left to check/);
  });
  it('keeps every paste within the limit and says how long it is', () => {
    for (const [i, p] of pieces().entries()) {
      expect(p.length).toBeLessThanOrEqual(5000);
      expect($$('.phead .meta')[i].textContent).toBe(`${p.length.toLocaleString('en-US')} of 5,000 characters`);
    }
  });
  it('shows how each paste must end, taken from its real ending', () => {
    for (const [i, p] of pieces().entries()) {
      const end = $$('.endcheck code')[i].textContent!.replace(/^…/, '');
      expect(end.length).toBeGreaterThan(8);
      expect(p.endsWith(end)).toBe(true);
    }
  });
  it('passes an independent safety check of what is on screen', () => { recheck(); });
  it("asks browser translation to leave every search string as it is", () => {
    const codes = [...document.querySelectorAll('code')];
    expect(codes.length).toBeGreaterThan(0);
    for (const c of codes) expect(c.getAttribute('translate'), c.textContent ?? '').toBe('no');
  });
  it('marks the example on a first visit and explains the essentials in place', () => {
    expect($('.example-note').textContent).toMatch(/This is an example/);
    expect($('[data-fam="0"]').textContent).toContain('Also covers Marill and Azurill: they keep their IVs when they evolve.');
    expect($('.steps').textContent).toMatch(/Select All, transfer/);
    expect($('.keeps').textContent).toMatch(/left to check: non-keepers the search can't tell apart from keepers/);
    expect($<HTMLDetailsElement>('.how-steps').open).toBe(true); // the step-by-step sits with the strings, open on a first visit
    expect($$('#result .piece')[0].compareDocumentPosition($('.how-steps')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // after the pastes
    expect($('#session #o-days')).not.toBeNull(); // the catch-age setting sits with the species, not in Options
    expect($('#opts #o-days')).toBeNull();
  });
  it('puts the settings in the URL, but saves nothing on the device until something changes', () => {
    expect(location.hash).toMatch(/^#s=/);
    expect(localStorage.getItem('ivsieve2')).toBeNull();
    expect(localStorage.getItem('ivsieve-setups')).toBeNull();
  });
  it('fills the bottom bar summary', () => {
    expect($('#bar').hidden).toBe(false);
    expect($('#bar-text').textContent).toMatch(/^\d+ pastes? · \d+\.\d% left to check$/);
    expect($('#bar-go').textContent).toMatch(/^Jump to strings [↑↓]$/);
    $<HTMLButtonElement>('#bar-go').click();
    expect(window.scrollTo).toHaveBeenCalled();
    expect(document.activeElement).toBe($('#result'));
    expect($('#result').classList.contains('arrived')).toBe(true);
  });
});

describe('copying', () => {
  it('copies the exact paste and marks it done', async () => {
    $<HTMLButtonElement>('[data-copy="0"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe(pieces()[0]);
    expect($('.piece').classList.contains('done')).toBe(true);
    expect($('[data-copy="0"]').textContent).toBe('Copied ✓');
  });
  it('copies a share link', async () => {
    $<HTMLButtonElement>('#share').click();
    await Promise.resolve();
    const [address, short] = clip.at(-1)!.split('#z='); // the short form, or the long one in the moment before that is ready
    expect(short ? `${address}#s=${longLink(short)}` : address).toBe(location.href);
  });
  it('offers a tag, review, then transfer path with the right searches', async () => {
    expect($('.review summary').textContent).toMatch(/Tag, review, then transfer/);
    expect($$('.review code.mini').map((c) => c.textContent)).toEqual(['#sieve', '183,184,298&!#sieve']);
    $<HTMLButtonElement>('[data-xcopy="0"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe('183,184,298&!#sieve');
    $<HTMLButtonElement>('[data-xcopy="1"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toBe('#sieve');
    // in the search model: after tagging what the strings select, the review shows exactly the rest
    const tagged = compile(pieces()[0]);
    const review = compile('183,184,298&!#sieve');
    for (const iv of [[15, 15, 15], [0, 15, 15], [15, 0, 0], [7, 7, 7]] as const) {
      const m = mon(iv, { cp: 900, hp: 120 });
      const selected = tagged(m);
      if (selected) m.tags.add('sieve');
      expect(review(m)).toBe(!selected);
    }
  });
  it('copies a paste test of the chosen length', async () => {
    expect($('.canary summary').textContent).toMatch(/5,000 characters/);
    $<HTMLButtonElement>('.canary [data-canary]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toHaveLength(5000);
  });
  it('says to run the paste test at 20,000 before switching to that limit', () => {
    expect($('#result').textContent).toMatch(/With a 20,000-character limit.*Only switch if the paste test passes on your device at 20,000 characters/s);
    expect($$('#opts [data-canary]')).toHaveLength(1);
  });
});
