// @vitest-environment jsdom
/** A link that can't be read (cut off when copied) says so, instead of quietly showing other settings. */
import { beforeAll, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example } from '../../src/app/state';

beforeAll(async () => { await boot(`#s=${encodeState({ ...example(), catchDays: 7 }).slice(0, -6)}`); }, 60_000);

it('shows a note that the link could not be read, which closes', () => {
  expect($('.shared-note').textContent).toMatch(/This link couldn't be read\. It may have been cut off when it was copied\./);
  ($('#link-close') as HTMLButtonElement).click();
  expect($('.shared-note')).toBeNull();
});
