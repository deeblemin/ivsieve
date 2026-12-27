// @vitest-environment jsdom
/** The way to report what the page can't notice by itself. */
import { beforeAll, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { decodeState } from '../../src/app/state';

beforeAll(async () => { await boot(); }, 60_000);

it('the report in the footer opens with the settings as they are when it is tapped', async () => {
  const a = $<HTMLAnchorElement>('#report');
  expect(a.getAttribute('href')).toBe('https://github.com/deeblemin/ivsieve/issues/new'); // before the script runs, and without it
  a.addEventListener('click', (e) => e.preventDefault());
  type($<HTMLInputElement>('[data-k="speciesName"]'), 'Medicham');
  await settle();
  a.click();
  const body = new URL(a.href).searchParams.get('body')!;
  expect(decodeState(/#s=(\S+)/.exec(body)![1])!.targets[0].species).toBe('medicham');
  expect(body).toContain('this report is public');
  expect(body).toMatch(/Characters per paste: 5000\nBuild: .+\nBrowser: .+/);
});
