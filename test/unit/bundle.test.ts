/** Several setups in one link: what goes in comes out, whatever was damaged or crafted is refused or cleaned. */
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import bundles5 from '../fixtures/bundles-v5.json';
import bundles6 from '../fixtures/bundles-v6.json';
import { prng } from '../helpers';
import { UnreadError, packSetups, readLinks, unpackSetups } from '../../src/app/bundle';
import { MAX_SETUPS, canonical, sentKey, type Incoming } from '../../src/app/setups';
import { LEAGUES, SCHEMA, encodeState, example, linksIn, migrate, rule, upgradeState, type State } from '../../src/app/state';

/** Golden links of every version: written once when that version shipped, never edited. */
const BUNDLES: Record<number, { name: string; link: string; lang: unknown; setups: { name: string; state: unknown }[] }[]> = { 5: bundles5, 6: bundles6 };
const ENGLISH = { lang: 'english', words: {} };
const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const craft = (data: unknown, v = SCHEMA) => `${v}.${deflateSync(typeof data === 'string' ? data : JSON.stringify(data)).toString('base64url')}`;
const why = (value: string) => unpackSetups(value).then(() => 'read', (e: UnreadError) => e.why);

describe('a link to several setups', () => {
  it('brings back every setup, name and order, with the game language once', async () => {
    const words = { shiny: 'brillante' };
    const list = [{ name: 'GL sweep', state: of('medicham', 'registeel') }, { name: '', state: of('lanturn') }, { name: 'ポケ 🎉', state: { ...of('azumarill'), catchDays: 3, guardsOff: ['!shadow'], extraGuards: '!traded' } }];
    const back = await unpackSetups(await packSetups(list.map((x) => ({ ...x, state: { ...x.state, lang: 'spanish', words } })), { lang: 'spanish', words }));
    expect(back.setups.map((x) => x.name)).toEqual(['GL sweep', '', 'ポケ 🎉']);
    expect(back.setups.map((x) => canonical(x.state))).toEqual(list.map((x) => canonical(x.state)));
    expect(back).toMatchObject({ lang: { lang: 'spanish', words }, more: 0 });
    expect(back.setups.every((x) => x.state.lang === 'english' && !x.notes.length)).toBe(true);
  });
  it('round-trips random setups', async () => {
    const { rand: r, pick } = prng(41);
    for (let k = 0; k < 40; k++) {
      const list: Incoming[] = Array.from({ length: 1 + Math.floor(r() * 12) }, (_, i) => ({ name: r() < 0.5 ? `Setup ${i}` : '', state: migrate({
        ...of(...Array.from({ length: 1 + Math.floor(r() * 5) }, () => pick(['medicham', 'lanturn', 'registeel', 'bastiodon', '']))),
        catchDays: pick([0, 1, 30]), prefer: pick(['left', 'pastes']), keepNundo: r() < 0.5, guardsOff: r() < 0.3 ? ['!shiny', '!shadow'] : [], guardsOn: r() < 0.3 ? ['!traded'] : [],
      }) }));
      for (const x of list) for (const t of x.state.targets) t.rules = Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ ...rule(pick(LEAGUES)), mode: pick(['top', 'stats'] as const), atkMin: pick(['', '101.5']), topN: pick(['25', '100', 'x']) }));
      const back = await unpackSetups(await packSetups(list, ENGLISH));
      expect(back.setups.map((x) => [x.name, canonical(x.state)])).toEqual(list.map((x) => [x.name, canonical(x.state)]));
    }
  });
  it('leaves out what is about the sender: "never powered up" and the paste length', async () => {
    const st = { ...of('medicham'), catchDays: 2, fresh: true, maxLen: 20000 };
    const { setups: [x] } = await unpackSetups(await packSetups([{ name: '', state: st }], ENGLISH));
    expect(x.state).toMatchObject({ catchDays: 2, fresh: false, maxLen: 5000 });
    expect(sentKey(x.state)).toBe(sentKey(st));
    // and one written into a crafted link is not believed
    expect((await unpackSetups(craft({ s: [{ t: [{ species: 'medicham' }], catchDays: 2, fresh: true }] }))).setups[0].state.fresh).toBe(false);
  });
  it('stays short: 10 setups fit one Discord message, a full device a chat', async () => {
    const ids = ['medicham', 'lanturn', 'registeel', 'bastiodon', 'azumarill', 'skarmory', 'altaria', 'swampert', 'umbreon', 'cresselia'];
    const list = (k: number) => Array.from({ length: k }, (_, i) => ({ name: `Setup number ${i}`, state: { ...of(ids[i % 10], ids[(i * 3 + 1) % 10], ids[(i * 7 + 2) % 10]), catchDays: i % 9 } }));
    expect((await packSetups(list(10), ENGLISH)).length).toBeLessThan(1200);
    expect((await packSetups(list(MAX_SETUPS), ENGLISH)).length).toBeLessThan(8000);
  });
  for (const [v, all] of Object.entries(BUNDLES)) for (const f of all) {
    it(`opens version ${v} link "${f.name}" as the same settings`, async () => {
      const back = await unpackSetups(f.link);
      expect(back.lang).toEqual(f.lang);
      expect(back.setups.map((x) => [x.name, sentKey(x.state)])).toEqual(f.setups.map((x) => [x.name, sentKey(migrate(upgradeState(x.state, +v)))]));
    });
  }
  it('has golden links for this settings version', () => { expect(BUNDLES[SCHEMA], 'add test/fixtures/bundles-v<n>.json: see docs/compatibility.md').toBeDefined(); });
});

describe('a link that is not whole', () => {
  it('is refused wherever it was cut or changed, never read as something else', async () => {
    const list = [{ name: 'GL sweep', state: of('medicham', 'registeel') }, { name: 'UL', state: of('lanturn') }];
    const link = await packSetups(list, ENGLISH);
    for (let i = 0; i < link.length; i++) expect(await why(link.slice(0, i)), `cut at ${i}`).toBe('damaged');
    for (let i = 2; i < link.length; i++) {
      const other = link.slice(0, i) + (link[i] === 'A' ? 'B' : 'A') + link.slice(i + 1);
      // The last letter can hold spare bits that mean nothing; a change there reads the same.
      const got = await unpackSetups(other).then((b) => b.setups.map((x) => [x.name, canonical(x.state)]), (e: UnreadError) => e.why);
      if (got !== 'damaged') { expect(i).toBe(link.length - 1); expect(got).toEqual(list.map((x) => [x.name, canonical(x.state)])); }
    }
  });
  it.each([['no setups', craft({ s: [] })], ['no list', craft({})], ['null', craft(null)], ['not JSON', craft('hello')], ['a list of nothing', craft({ s: [null, 3] })], ['not a link', 'x'], ['version 0', craft({ s: [{ t: [] }] }, 0)]])('refuses %s', async (_, value) => {
    expect(await why(value)).toBe('damaged');
  });
  it('says when it needs a newer page, or a newer browser', async () => {
    expect(await why(craft({ s: [{ t: [] }] }, SCHEMA + 1))).toBe('newer');
    const link = await packSetups([{ name: '', state: example() }], ENGLISH);
    vi.stubGlobal('DecompressionStream', undefined); vi.stubGlobal('CompressionStream', undefined);
    try {
      expect(await why(link)).toBe('browser');
      await expect(packSetups([{ name: '', state: example() }], ENGLISH)).rejects.toMatchObject({ why: 'browser' });
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('a crafted link', () => {
  it('stops unpacking past what a browser could hold', async () => {
    expect(await why(craft(`{"s":[{"t":[]}],"x":"${'a'.repeat(30_000_000)}"}`))).toBe('damaged');
  });
  it('holds at most what one device keeps, and says how many more there were', async () => {
    const b = await unpackSetups(craft({ s: Array.from({ length: 250 }, () => ({ t: [{ species: 'medicham' }] })) }));
    expect([b.setups.length, b.more]).toEqual([MAX_SETUPS, 150]);
  });
  it('gets its settings cleaned like any link, and says what was left out', async () => {
    const { setups: [x] } = await unpackSetups(craft({ s: [{ t: Array.from({ length: 40 }, () => ({ species: 'medicham' })), extraGuards: '<b>x</b>&!traded', junk: 1, maxLen: 9 }] }));
    expect(x.state.targets).toHaveLength(30);
    expect(x.state.extraGuards).toBe('!traded');
    expect(x.state).not.toHaveProperty('junk');
    expect(x.notes).toHaveLength(2);
  });
  it('gets names cleaned of hidden and turning characters, and cut to size', async () => {
    const { setups } = await unpackSetups(craft({ s: [{ n: '\u202eevil\u200b  \n name', t: [] }, { n: 'x'.repeat(500), t: [] }, { n: { a: 1 }, t: [] }] }));
    expect(setups.map((x) => x.name)).toEqual(['evil name', 'x'.repeat(40), '']);
  });
  it.each(['\u{1F468}\u200d\u{1F469}\u200d\u{1F467} family', '\u2764\ufe0f\u200d\u{1F525} GL', '\u{1F469}\u{1F3FD}\u200d\u{1F680}', '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645', '\u0915\u094d\u200d\u0937'])('keeps the joiners that are part of the writing in a name (%s)', async (name) => {
    expect((await unpackSetups(await packSetups([{ name, state: of('medicham') }], ENGLISH))).setups[0].name).toBe(name);
  });
  it('has no lookbehind in its patterns, which would stop the file from loading in Safari before 16.4', () => {
    expect(readFileSync('src/app/bundle.ts', 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
  it.each(['a\u200db', 'a\u200cb', '\u200dab', 'ab\u200d', 'a\u200d\u{1F525}', '\u{1F525}\u200db', '\u{1F468}\u200b\u{1F469}', '\u0645b\u200d\u{1F525}', '\u{1F525}\u200db\u0645'])('takes out joiners that only hide in a name', async (name) => {
    expect((await unpackSetups(craft({ s: [{ n: name, t: [] }] }))).setups[0].name).toBe(name.replace(/[\u200b-\u200d]/g, ''));
  });
  it('gets a word that carries search syntax refused', async () => {
    expect((await unpackSetups(craft({ s: [{ t: [] }], l: 'spanish', w: { shiny: 'x,4*', lucky: 'suertudo' } }))).lang).toEqual({ lang: 'spanish', words: { lucky: 'suertudo' } });
  });
});

describe('links in a pasted text', () => {
  it('finds each link once, one setup or several, among other words', async () => {
    const s = encodeState(of('lanturn')), b = await packSetups([{ name: 'A', state: of('medicham') }, { name: 'B', state: of('registeel') }], ENGLISH);
    const text = `[10:32] Dan: my setups (https://ivsieve.com/#b=${b}).\nand **https://ivsieve.com/#s=${s}**, again https://ivsieve.com/#s=${s}!`;
    expect(linksIn(text)).toEqual([{ kind: 'b', value: b }, { kind: 's', value: s }]);
    expect(linksIn('https://example.com/#x=5.abc and nothing else')).toEqual([]);
    const all = await readLinks(linksIn(text));
    expect(all.setups.map((x) => x.state.targets[0].species)).toEqual(['medicham', 'registeel', 'lanturn']);
    expect(all).toMatchObject({ unread: 0, more: 0, lang: ENGLISH });
  });
  it('reads what it can, and counts what it can\'t', async () => {
    const s = encodeState(of('lanturn'));
    expect(await readLinks([{ kind: 'b', value: '5.abc' }, { kind: 's', value: s }])).toMatchObject({ unread: 1, setups: [{ name: '' }] });
    await expect(readLinks([{ kind: 'b', value: '9.abc' }])).rejects.toMatchObject({ why: 'newer' });
    await expect(readLinks([{ kind: 's', value: '5.!' }])).rejects.toMatchObject({ why: 'damaged' });
  });
  it('takes no game language from links that disagree on it', async () => {
    const link = (lang: string) => ({ kind: 's' as const, value: encodeState({ ...example(), lang }) });
    expect((await readLinks([link('spanish'), link('german')])).lang).toBeUndefined();
    expect((await readLinks([link('spanish'), link('spanish')])).lang).toEqual({ lang: 'spanish', words: {} });
  });
});

describe('several links of several setups', () => {
  it('counts what didn\'t fit in all of them, and keeps a language they agree on', async () => {
    const full = craft({ s: Array.from({ length: MAX_SETUPS + 7 }, () => ({ t: [{ species: 'medicham' }] })), l: 'german' });
    const b = { kind: 'b' as const, value: full };
    expect(await readLinks([b])).toMatchObject({ more: 7, lang: { lang: 'german', words: {} } });
    const two = await readLinks([b, { ...b, value: craft({ s: [{ t: [] }], l: 'french' }) }]);
    expect([two.setups.length, two.more, two.lang]).toEqual([MAX_SETUPS, 8, undefined]);
  });
  it('carries a game language without word fixes', async () => {
    const lang = { lang: 'german', words: {} };
    expect((await unpackSetups(await packSetups([{ name: '', state: of('medicham') }], lang))).lang).toEqual(lang);
  });
  it('never believes "never powered up" from a link of one setup either', async () => {
    const value = encodeState({ ...of('medicham'), catchDays: 2, fresh: true });
    expect((await readLinks([{ kind: 's', value }])).setups[0].state).toMatchObject({ catchDays: 2, fresh: false });
  });
  it('skips what is no setup and reads the rest', async () => {
    expect((await unpackSetups(craft({ s: [null, 3, 'x', { t: [{ species: 'medicham' }] }] }))).setups.map((x) => x.state.targets[0].species)).toEqual(['medicham']);
  });
  it('sends word fixes made in English too', async () => {
    const lang = { lang: 'english', words: { shiny: 'glossy' } };
    expect((await unpackSetups(await packSetups([{ name: '', state: of('medicham') }], lang))).lang).toEqual(lang);
  });
});
