// @vitest-environment jsdom
/** A game language the page doesn't have, named like something built into JavaScript: from a link, or already saved on the device. */
import { beforeEach, expect, it } from 'vitest';
import { $, pieces, reopen, settle } from './setup';
import { encodeState, example } from '../../src/app/state';

beforeEach(() => localStorage.clear());

it('opens a link that names one, in English, and the page still opens afterwards', async () => {
  await reopen(`#s=${encodeState({ ...example(), lang: 'constructor' })}`);
  await settle();
  expect($('.shared-note').textContent).toContain("isn't one this page has");
  expect(pieces().join()).toContain('!shiny');
  await reopen();
  await settle();
  expect(pieces().join()).toContain('!shiny');
}, 60_000);

it('opens on a device that saved one before the page left it out', async () => {
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'constructor', words: {}, chosen: true, fixes: {} }));
  await reopen();
  await settle();
  expect(pieces().join()).toContain('!shiny');
}, 60_000);
