// @vitest-environment jsdom
/** What new setups keep on this device: read, compared and described, and what "Start fresh" makes of it. */
import { beforeEach, expect, it, vi } from 'vitest';
import { LANGUAGES } from '../../src/app/i18n';
import { STARTS_KEY, describeStarts, readStarts, restart, sameStarts, startsOf, typedToo, writeStarts } from '../../src/app/starts';
import { BUILT, ONLY_SHADOW, SCHEMA, TRADED, example, setShadows, type State } from '../../src/app/state';

const st = (x: Partial<State>): State => ({ ...example(), ...x });
beforeEach(() => localStorage.clear());

it('holds every setting under What to keep: a new setting must be put on one side or the other', () => {
  const others = ['targets', 'catchDays', 'fresh', 'maxLen', 'prefer', 'lang', 'words'];
  expect([...Object.keys(startsOf(example())), ...others].sort()).toEqual(Object.keys(example()).sort());
});

it('is read back as it was saved, and is nothing while it equals the site\'s defaults', () => {
  expect(readStarts()).toBeNull();
  writeStarts(startsOf(st({ guardsOff: ['!xxs'], guardsOn: [TRADED], keepNundo: false, extraGuards: '!hatched' })));
  expect(readStarts()).toEqual({ keepHundo: true, keepFunctional: true, keepNundo: false, guardsOff: ['!xxs'], guardsOn: [TRADED], extraGuards: '!hatched' });
  writeStarts(startsOf(example()));
  expect(readStarts()).toBeNull();
});

it('falls back to the site\'s defaults when what is saved is damaged, and drops what it doesn\'t know', () => {
  for (const bad of ['', '{', '[]', '"x"', '5', '{}', '{"schema":0,"guardsOff":["!xxs"]}', '{"schema":"5","guardsOff":["!xxs"]}', `{"schema":${SCHEMA},"guardsOff":"!xxs"}`]) {
    localStorage.setItem(STARTS_KEY, bad);
    expect(readStarts(), bad).toBeNull();
  }
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: SCHEMA, guardsOff: ['!xxs', '!madeup'], targets: [{ species: 'mewtwo' }], fresh: true, extraGuards: '!hatched&<b>' }));
  expect(readStarts()).toEqual({ ...startsOf(example()), guardsOff: ['!xxs'], extraGuards: '!hatched' });
});

it('never carries over which Shadow Pokémon are sorted, which is about one batch', () => {
  for (const to of ['only', 'both'] as const) {
    const s = st({}); setShadows(s, to);
    expect(sameStarts(s, example())).toBe(true);
    expect(startsOf(s)).toEqual(startsOf(example()));
  }
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: SCHEMA, guardsOff: ['!shadow', '!xxs'], guardsOn: [ONLY_SHADOW] }));
  expect(readStarts()).toMatchObject({ guardsOff: ['!xxs'], guardsOn: [] });
});

it('choices saved by an earlier settings version go through its defaults and upgrade steps, as a link of that version does', () => {
  // Version 4 had no guardsOn: its upgrade step sets it empty, whatever is there.
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: 4, guardsOff: ['!xxs'], guardsOn: [TRADED] }));
  expect(readStarts()).toEqual({ ...startsOf(example()), guardsOff: ['!xxs'] });
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: SCHEMA + 1, guardsOff: ['!xxs'] })); // a newer page's
  expect(readStarts()?.guardsOff).toEqual(['!xxs']);
});

it('lasts for the visit where the device can\'t save it, and says so', async () => {
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  expect(writeStarts(startsOf(st({ guardsOff: ['!xxs'] })))).toBe(false);
  expect(readStarts()?.guardsOff).toEqual(['!xxs']);
  set.mockRestore();
  expect(writeStarts(null)).toBe(true);
  expect(readStarts()).toBeNull();
});

it('compares what is kept, not the order it was chosen in', () => {
  expect(sameStarts(st({ guardsOff: ['!xxs', '!xxl'], extraGuards: '!a&!b' }), st({ guardsOff: ['!xxl', '!xxs'], extraGuards: '!b & !a' }))).toBe(true);
  expect(sameStarts(st({ extraGuards: '!a' }), example())).toBe(false);
});

it('says how it differs', () => {
  expect(describeStarts(startsOf(st({ guardsOff: ['!xxs', '!favorite'], keepNundo: false, guardsOn: [TRADED, BUILT], extraGuards: '!hatched&!3*&!4*' }))))
    .toBe('not kept: favorited, XXS and nundos; also kept: traded, near the Great or Ultra League CP cap and 3 stars or better; with your search terms !hatched');
});

it('says only what differs', () => {
  const says = (x: Partial<State>) => describeStarts(startsOf(st(x)));
  expect([{}, { keepHundo: false }, { guardsOn: [TRADED] }, { guardsOn: [BUILT] }, { extraGuards: '!3*&!4*' }, { extraGuards: '!hatched&!kanto' }].map(says))
    .toEqual(['', 'not kept: hundos', 'also kept: traded', 'also kept: near the Great or Ultra League CP cap', 'also kept: 3 stars or better', 'with your search terms !hatched&!kanto']);
  expect([says({ extraGuards: `!${'a'.repeat(59)}` }), says({ extraGuards: `!${'a'.repeat(60)}` })]).toEqual([`with your search terms !${'a'.repeat(59)}`, `with your search terms !${'a'.repeat(59)}…`]);
});

it('starting fresh changes only what is kept, going by this device\'s own choices', () => {
  const now = st({ catchDays: 3, lang: 'german', prefer: 'left', guardsOff: ['!shiny', '!xxs'], targets: [{ species: 'medicham', family: false, rules: [] }] });
  expect(restart(now)).toEqual({ ...now, guardsOff: [] });
  writeStarts(startsOf(st({ guardsOff: ['!xxs'] })));
  expect(restart(now)).toEqual({ ...now, guardsOff: ['!xxs'] });
});

it('starting fresh never keeps less than before, whatever new setups start with', () => {
  const start = startsOf(st({ guardsOff: ['!xxs', '!shadow'], keepNundo: false, guardsOn: [TRADED], extraGuards: '!hatched' }));
  const now = st({ guardsOff: ['!xxs', '!shiny'], keepHundo: false, guardsOn: [BUILT], extraGuards: '!eggsonly' });
  expect(restart(now, start)).toMatchObject({ guardsOff: ['!xxs'], keepHundo: true, keepNundo: true, guardsOn: [TRADED, BUILT], extraGuards: '!eggsonly&!hatched' });
  const only = st({}); setShadows(only, 'only');
  expect(restart(only, start)).toMatchObject({ guardsOff: [], guardsOn: [TRADED] });
  expect(restart(only)).toMatchObject({ guardsOff: [], guardsOn: [] });
  const long = `!${'a'.repeat(495)}`;
  expect(restart(st({ extraGuards: long }), start).extraGuards).toBe(long);
  expect(restart(st({ extraGuards: long }), startsOf(st({ extraGuards: '!3*&!4*' }))).extraGuards).toBe(`${long}&!3*&!4*`); // stars don't count
});

it('starting fresh brings back each kept kind and protection on its own, and never twice the same term', () => {
  const site = startsOf(example());
  for (const k of ['keepHundo', 'keepFunctional', 'keepNundo'] as const) {
    expect(restart(st({ [k]: false }), site)[k], k).toBe(true);
    expect(restart(st({}), { ...site, [k]: false })[k], k).toBe(true); // on here: it stays
    expect(restart(st({ [k]: false }), { ...site, [k]: false })[k], k).toBe(false);
  }
  expect(restart(st({ extraGuards: '!hatched' }), { ...site, extraGuards: '!hatched&!kanto' }).extraGuards).toBe('!hatched&!kanto');
  expect(restart(st({ guardsOff: ['!shiny', '!xxs'] }), { ...site, guardsOff: ['!xxs'] }).guardsOff).toEqual(['!xxs']);
});

it('choices equal to the site\'s defaults are none, however they came to be saved', () => {
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: SCHEMA, ...startsOf(example()) }));
  expect(readStarts()).toBeNull();
});

it('reads choices saved by a newer page as far as it knows them', () => {
  localStorage.setItem(STARTS_KEY, JSON.stringify({ schema: SCHEMA + 1, guardsOff: ['!xxs'], keepNundo: false, later: true }));
  expect(readStarts()).toEqual({ ...startsOf(example()), guardsOff: ['!xxs'], keepNundo: false });
});

it('knows a protection typed by hand in every game language, in English or in its own word', () => {
  for (const [lang, { terms }] of Object.entries(LANGUAGES)) for (const w of ['traded', 'shiny', 'shadow']) {
    for (const typed of [`!${w}`, `!${terms[w]}`]) expect(typedToo({ ...example(), lang, extraGuards: `!4*&${typed}` })(`!${w}`), `${lang} ${typed}`).toBe(true);
    for (const typed of [w, `!${terms[w]},!hatched`, `!${terms.lucky}`]) expect(typedToo({ ...example(), lang, extraGuards: typed })(`!${w}`), `${lang} ${typed}`).toBe(false);
  }
});
