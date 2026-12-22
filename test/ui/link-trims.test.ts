// @vitest-environment jsdom
/** A link over the page's limits (from an older version, or edited by hand) opens with a note saying what was left out. */
import { beforeAll, expect, it } from 'vitest';
import { $, $$, boot } from './setup';
import { MAX_TARGETS, SCHEMA, compact, example } from '../../src/app/state';

beforeAll(async () => {
  const c = compact(example());
  const t = (c.t as unknown[])[0];
  const raw = { ...c, t: Array.from({ length: MAX_TARGETS + 4 }, () => t) };
  const b64 = btoa(JSON.stringify(raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await boot(`#s=${SCHEMA}.${b64}`);
}, 60_000);

it('lists what the link lost among its notes', () => {
  expect($$('.card')).toHaveLength(MAX_TARGETS);
  expect($('.shared-note').textContent).toContain(`This link had ${MAX_TARGETS + 4} species, more than the ${MAX_TARGETS} one setup holds`);
});
