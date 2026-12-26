// @vitest-environment jsdom
/** A tag in the game named like a search word breaks that word, and no string can work around it: the page asks once, for each word. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { TYPES } from '../../src/app/translate';
import { $, boot, flush, pieces, settle, tick } from './setup';

let tagRisks: typeof import('../../src/app/beforeCopying').tagRisks, tagsCovered: typeof import('../../src/app/beforeCopying').tagsCovered;
const risks = (texts: string[]) => [...tagRisks(texts).keys()];
const listed = () => $('#tag-names .names').textContent!.split(', ').map((x) => (x.startsWith('any type') ? '@type' : x.startsWith('any number') ? '@number' : x));
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'persian', family: true, rules: [rule('great')] }] })}`, false);
  ({ tagRisks, tagsCovered } = await import('../../src/app/beforeCopying')); // after the address is set: it reads the settings there
}, 60_000);

describe('names a tag can break', () => {
  it('are words, in any language, and what follows "@", and never a player\'s own tag', () => {
    expect(risks(['52,53,0-3attack,4hp,0*,cp63-80,hp20&!galar&!shiny&!@special&!#&!#sieve&buddy0,mega0', 'age0-2&!Shiny'])).toEqual(['galar', 'shiny', 'special']);
    expect(risks(['!caramelo++&!doce gg&!きょだいまっくす&!@わざ&cp-1449,cp1501-'])).toEqual(['caramelo++', 'doce gg', 'きょだいまっくす', 'わざ']);
  });
  it('are numbers left out, as one entry, and types: one by one, or as one entry when all 18 are there', () => {
    expect(risks(['!@1fire&!ghost&!6&52,!99'])).toEqual(['1fire', 'ghost', '@number']);
    const all = tagRisks([`${TYPES.map((t) => `!@3${t}`).join('&')}&!@special&!6`]);
    expect([...all.keys()]).toEqual(['special', '@type', '@number']);
    expect(Object.assign(document.createElement('p'), { innerHTML: all.get('@type')!.html }).textContent).toBe('any type (such as fairy or 3fairy)');
    expect(tagRisks(['!6,1hp&!99&!6,2hp']).get('@number')!.names).toEqual(['6', '99']);
    expect(all.get('@type')!.names).toEqual(TYPES.flatMap((t) => [t, `3${t}`]));
  });
});

describe('the question about tags', () => {
  const copies = () => vi.mocked(navigator.clipboard.writeText).mock.calls.map(([t]) => t);
  it('takes no room until the first Copy', () => {
    expect(document.querySelector('#tag-names')).toBeNull();
    expect($('.stays .checked + .meta').textContent).toContain('galar'); // where the words can be read at any time
  });
  it('comes in place of the button tapped, with nothing copied, and names every such word in the strings', async () => {
    $('[data-copy="0"]').click();
    await flush();
    expect(copies()).toEqual([]);
    expect(document.querySelector('[data-copy="0"]')).toBeNull();
    expect(document.activeElement).toBe($('#tag-names'));
    expect($('#tag-names').textContent).toMatch(/^Not copied yet\. Do you have a tag in the game with one of these names, in capitals or not\?/);
    expect(listed()).toEqual([...risks(pieces()).filter((x) => x !== '@number'), '@number']); // numbers are asked about at once, needed yet or not
    for (const w of ['shadow', 'adventureeffect', 'candyxl', 'locationbackground', 'galar', 'alola', 'special', '@type']) expect(listed()).toContain(w);
  });
  it('offers a search for Pokémon with any of those tags, every type in full, and says what it can\'t find', async () => {
    $('#tag-names [data-xcopy]').click();
    await flush();
    const search = copies().pop()!;
    vi.mocked(navigator.clipboard.writeText).mockClear();
    for (const x of [...tagRisks(pieces()).values()].flatMap((r) => r.names)) expect(search.split(',')).toContain(`#${x}`);
    expect(search.length).toBeLessThanOrEqual(5000);
    expect(search.length).toBeGreaterThan(4990); // filled with Pokédex numbers
    for (const w of ['#shadow', '#special', '#fairy', '#3fairy']) expect(search.split(',')).toContain(w);
    expect($('#tag-names').textContent).toContain('It misses tags no Pokémon has');
    expect($('[data-tags-ok]')).not.toBeNull(); // still waiting for the answer
  });
  it('copies with the same tap that answers it, and is not asked again', async () => {
    $('[data-tags-ok]').click();
    await flush();
    expect(copies()).toEqual([pieces()[0]]);
    expect($('[data-copy="0"]').textContent).toBe('Copied ✓');
    expect(document.activeElement).toBe($('[data-copy="0"]'));
    expect(JSON.parse(localStorage.getItem('ivsieve-tag-names-ok')!)).toContain('shadow');
    $('[data-copy="0"]').click();
    await flush();
    expect(copies()).toHaveLength(2);
  });
  it('is asked again for a word that was not in the strings then, and only for that one', async () => {
    tick($<HTMLInputElement>('[data-guard-on="!traded"]'), true);
    await settle();
    $('[data-copy="0"]').click();
    await flush();
    expect(copies()).toEqual([]);
    expect(listed()).toEqual(['traded']);
    expect($('#tag-names').textContent).toContain('with this name');
  });
  it('is not asked again for a species whose number was in the search, and is for one that didn\'t fit, with all the rest', async () => {
    const { tagNames } = await import('../../src/app/device');
    const { SPECIES } = await import('../../src/data');
    const known = tagNames.read(), rest = [...new Set(SPECIES.map((s) => String(s.dex)))].filter((d) => !known.has(d));
    expect(JSON.parse(localStorage.getItem('ivsieve-tag-names-ok')!)).toEqual([...known]); // all of them kept
    expect(known.has('183')).toBe(true);
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.length).toBeLessThan(60);
    expect(tagsCovered(['!183,0-1attack'])).toEqual([]);
    expect(tagsCovered(['!male'])).toEqual(['male']); // a new word alone doesn't bring numbers back
    expect(tagsCovered([`!${rest[3]},0-1attack`])[0]).toBe(rest[3]);
    expect(tagsCovered([`!${rest[3]},0-1attack`]).sort()).toEqual(rest.sort());
  });
});
