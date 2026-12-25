// @vitest-environment jsdom
/** A tag in the game named like a search word breaks that word, and no string can work around it: the page asks once, for each word. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { $, boot, flush, pieces, settle, tick } from './setup';

let bareWords: typeof import('../../src/app/beforeCopying').bareWords;
const listed = () => $('#tag-names p[translate]').textContent!.split(', ');
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'persian', family: true, rules: [rule('great')] }] })}`, false);
  ({ bareWords } = await import('../../src/app/beforeCopying')); // after the address is set: it reads the settings there
}, 60_000);

describe('words a tag can be named like', () => {
  it('are those that stand alone, in any language, and never a number, a tag or an attack', () => {
    expect(bareWords(['52,53&!53,0-3attack,4hp,0*,cp63-80,hp20&!galar&!shiny&!@special&!#&!#sieve&buddy0&!@3fire&53,mega0', 'age0-2&!Shiny'])).toEqual(['galar', 'shiny']);
    expect(bareWords(['!caramelo++&!doce gg&!きょだいまっくす&cp-1449,cp1501-'])).toEqual(['caramelo++', 'doce gg', 'きょだいまっくす']);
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
    expect(listed()).toEqual(bareWords(pieces()));
    for (const w of ['shadow', 'adventureeffect', 'candyxl', 'locationbackground', 'galar', 'alola']) expect(listed()).toContain(w);
  });
  it('is where the way past the string leads while it stands in for the Copy button', () => {
    $('#go-keep').focus();
    $('[data-past="0"]').click();
    expect(document.activeElement).toBe($('#tag-names'));
  });
  it('says the strings are updating after a change, as the Copy button does, and works again after', async () => {
    tick($<HTMLInputElement>('[data-guard="!xxl"]'), false);
    expect($('#result').classList.contains('stale')).toBe(true);
    expect($('[data-tags-ok]').textContent).toBe('Updating…');
    expect($('#bar-text').textContent).toBe('Updating…');
    $('[data-tags-ok]').click();
    await settle();
    expect(copies()).toEqual([]);
    expect($('[data-tags-ok]').textContent).toBe('No such tag: copy');
    expect($('[data-tags-ok]').hasAttribute('aria-disabled')).toBe(false);
    expect(listed()).not.toContain('xxl');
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
