// @vitest-environment jsdom
/** What is off is said beside the strings: every optional protection, and the first few of the usual ones with how many more. All of it is under "What stays". */
import { beforeEach, expect, it } from 'vitest';
import { $, reopen, settle } from './setup';
import { BUILT, GUARD_LABELS, TRADED, encodeState, example, rule, type State } from '../../src/app/state';

beforeEach(() => localStorage.clear());
const open = async (over: Partial<State> = {}, starts = '') => {
  if (starts) localStorage.setItem('ivsieve-starts', starts);
  await reopen(`#s=${encodeState({ ...example(), targets: [{ species: 'gastrodon', family: true, rules: [rule('great')] }], ...over })}`);
  await settle();
};
const text = (s: string) => $(s).textContent!.replace(/\s+/g, ' ');
const every = GUARD_LABELS.map(([t]) => t).filter((t) => t !== '!shadow'); // Shadow is chosen with the catches
const ALL_OFF = { guardsOff: every, keepHundo: false, keepFunctional: false, keepNundo: false };

it('names all three optional ones that are off by default', async () => {
  await open();
  expect(text('#before')).toContain('Not kept: traded, near the Great or Ultra League CP cap and 3 stars or better. Change what to keep');
  expect(text('#result .keeps')).toContain('under What to keep: traded, near the Great or Ultra League CP cap, 3 stars or better, old Pokémon and ones you like for other reasons.');
  expect(text('#result')).not.toContain('Not protected in this setup');
}, 60_000);

it('says nothing is left out once all three are on', async () => {
  await open({ guardsOn: [TRADED, BUILT], extraGuards: '!3*&!4*' });
  expect(text('#before')).not.toContain('Not kept');
  expect(text('#result .keeps')).toContain('under What to keep: old Pokémon and ones you like for other reasons.');
}, 60_000);

it('counts one typed by hand as on', async () => {
  await open({ extraGuards: `${TRADED}&!3*&!4*` });
  expect(text('#before')).toContain('Not kept: near the Great or Ultra League CP cap. Change what to keep');
}, 60_000);

it('names a single usual one that is off once, with the optional ones apart', async () => {
  await open({ guardsOff: ['!xxs'] });
  expect(text('#result')).toContain('Not protected in this setup: XXS. Change it');
  expect(text('#before')).toContain('Not kept: traded, near the Great or Ultra League CP cap and 3 stars or better.');
}, 60_000);

it('with everything off, names the ones players would regret most and how many more, and lists all under What stays', async () => {
  await open(ALL_OFF);
  expect(text('#result')).toContain(`Not protected in this setup: Favorited, Tagged (any tag), Shiny, Hundos and ${every.length + 3 - 4} more. Change it under What to keep.`);
  const all = text('#result .keeps');
  for (const l of ['favorited', 'tagged', 'shiny', 'hundos', 'functional hundos', 'nundos', 'lucky', 'XXS', 'Gigantamax', 'ever Mega Evolved', 'traded', '3 stars or better']) expect(all).toContain(l);
}, 60_000);

it('shortens the ones the player chose for every new setup the same way', async () => {
  const guardsOff = every.filter((t) => t !== '!favorite' && t !== '!#');
  await open({ ...ALL_OFF, guardsOff }, JSON.stringify({ schema: 5, ...ALL_OFF, guardsOff }));
  expect(text('#result')).toContain(`Not kept, as you chose for new setups: shiny, hundos, lucky, purified and ${guardsOff.length + 3 - 4} more.`);
  expect(text('#result')).not.toContain('Not protected in this setup');
}, 60_000);
