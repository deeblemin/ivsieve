// @vitest-environment jsdom
/** After reloading onto the current release because the language's names were gone: back at the picker, saying why. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';

beforeAll(async () => {
  sessionStorage.setItem('ivsieve-stale-reload', JSON.stringify({ t: Date.now(), where: 'lang', y: 0 }));
  await boot();
}, 60_000);

describe('returning after a reload onto the current release', () => {
  it('opens the game language, focused on the picker, with a note', () => {
    expect($<HTMLDetailsElement>('.lang-box').open).toBe(true);
    expect(document.activeElement?.id).toBe('o-lang');
    expect($('#lang-note').textContent).toBe('Updated to the latest version.');
  });
  it('does it once', () => {
    expect(JSON.parse(sessionStorage.getItem('ivsieve-stale-reload')!).back).toBe(true);
  });
});
