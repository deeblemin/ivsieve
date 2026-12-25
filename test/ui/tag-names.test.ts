// @vitest-environment jsdom
/** A tag in the game named like a search word breaks that word, and no string can work around it: the page asks once, for each word. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { $, boot, flush, pieces, settle, tick } from './setup';

let tagRisks: typeof import('../../src/app/beforeCopying').tagRisks;
const risks = (texts: string[]) => [...tagRisks(texts).keys()];
const listed = () => $('#tag-names .names').textContent!.split(', ').map((x) => (x.startsWith('any type') ? '@type' : x.startsWith('any number') ? '@number' : x));
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'persian', family: true, rules: [rule('great')] }] })}`, false);
  ({ tagRisks } = await import('../../src/app/beforeCopying')); // after the address is set: it reads the settings there
}, 60_000);

describe('names a tag can break', () => {
  it('are words, in any language, and what follows "@", and never a player\'s own tag', () => {
    expect(risks(['52,53,0-3attack,4hp,0*,cp63-80,hp20&!galar&!shiny&!@special&!#&!#sieve&buddy0,mega0', 'age0-2&!Shiny'])).toEqual(['galar', 'shiny', 'special']);
    expect(risks(['!caramelo++&!doce gg&!きょだいまっくす&!@わざ&cp-1449,cp1501-'])).toEqual(['caramelo++', 'doce gg', 'きょだいまっくす', 'わざ']);
  });
  it('are types and numbers left out, each asked about once with an example from the strings', () => {
    const all = tagRisks(['!@3fuego&!@3hada&!ghost&!6&!99,52']);
    expect([...all.keys()]).toEqual(['ghost', '@type', '@number']);
    expect([...all.values()].map((x) => x.replace(/<[^>]*>/g, ''))).toEqual(['ghost', 'any type (such as hada or 3hada)', 'any number (such as 99)']);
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
    expect(listed()).toEqual(risks(pieces()));
    for (const w of ['shadow', 'adventureeffect', 'candyxl', 'locationbackground', 'galar', 'alola', 'special', '@type']) expect(listed()).toContain(w);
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
});
