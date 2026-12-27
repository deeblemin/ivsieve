// @vitest-environment jsdom
/** The way to report what the page can't notice by itself. */
import { beforeAll, expect, it } from 'vitest';
import { $, reopen, settle, type } from './setup';
import { decodeState, encodeState, example, LEAGUES, MAX_TARGETS, rule, type State } from '../../src/app/state';
import { PICKABLE } from '../../src/data';
import { longLink } from '../../src/app/zip';

const settingsIn = async (body: string): Promise<State> => {
  const [, kind, data] = /#([sz])=(\S+)/.exec(body)!;
  return decodeState(kind === 's' ? data : await longLink(data) ?? '')!;
};

beforeAll(async () => { await reopen(); }, 60_000);

it('the report in the footer opens with the settings as they are when it is tapped', async () => {
  const a = $<HTMLAnchorElement>('#report');
  expect(a.getAttribute('href')).toBe('https://github.com/deeblemin/ivsieve/issues/new'); // before the script runs, and without it
  a.addEventListener('click', (e) => e.preventDefault());
  type($<HTMLInputElement>('[data-k="speciesName"]'), 'Medicham');
  await settle();
  a.click();
  const body = new URL(a.href).searchParams.get('body')!;
  expect((await settingsIn(body)).targets.map((t) => t.species)).toEqual(['medicham']);
  expect(body).toContain('this report is public');
  expect(body).toMatch(/Characters per paste: 5000\nBuild: .+\nBrowser: .+/);
});

it('a report about the fullest setup still has all of its settings, and an address GitHub accepts', async () => {
  const rules = LEAGUES.map((l) => ({ ...rule(l), mode: 'stats' as const, atkMin: '100.5', defMin: '99.1', hpMin: '100', productMin: '1200000' }));
  await reopen(`#s=${encodeState({ ...example(), targets: PICKABLE.slice(0, MAX_TARGETS).map((s) => ({ species: s.id, family: true, rules })) })}`);
  await settle();
  const a = $<HTMLAnchorElement>('#report');
  a.addEventListener('click', (e) => e.preventDefault());
  a.click();
  const body = new URL(a.href).searchParams.get('body')!;
  expect((await settingsIn(body)).targets).toHaveLength(MAX_TARGETS); // the long form of the link was cut off at 6,000 characters
  expect(body).toContain('Browser: ');
  expect(a.href.length).toBeLessThan(8000);
}, 60_000);
