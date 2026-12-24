// @vitest-environment jsdom
/** What a button is called when spoken holds what it shows, so voice control can press it by its visible words. */
import { beforeEach, expect, it } from 'vitest';
import { $$, reopen as open } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

const plain = (x: string | null) => (x ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

it('every button and link with a label of its own keeps its visible words in it', async () => {
  const st: State = { ...example(), targets: ['mewtwo_mega_x', 'pumpkaboo_large', ''].map((species) => ({ species, family: true, rules: [rule('great'), rule('ultra')] })), guardsOff: ['!shiny'], catchDays: 3 };
  await open(`#s=${encodeState(st)}`);
  const labelled = $$('button[aria-label], a[aria-label]');
  expect(labelled.length).toBeGreaterThan(5);
  const off = labelled.filter((b) => !plain(b.getAttribute('aria-label')).includes(plain(b.textContent))).map((b) => `"${b.textContent}" is called "${b.getAttribute('aria-label')}"`);
  expect(off).toEqual([]);
  expect($$('[data-del]').map((b) => b.getAttribute('aria-label'))).toEqual(['Remove this species: Mewtwo (Mega X)', 'Remove this species: Pumpkaboo (Large)', 'Remove this species']);
}, 60_000);
