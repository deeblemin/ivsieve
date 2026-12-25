// @vitest-environment jsdom
/** A tag in the game named like a search word breaks that word, and no string can work around it: the page asks once, for each word. */
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { $, boot, pieces, settle, tick } from './setup';

let bareWords: typeof import('../../src/app/beforeCopying').bareWords;
const listed = () => $('#tag-names p[translate]').textContent!.split(', ');
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'persian', family: true, rules: [rule('great')] }] })}`);
  ({ bareWords } = await import('../../src/app/beforeCopying')); // after the address is set: it reads the settings there
}, 60_000);

describe('words a tag can be named like', () => {
  it('are those that stand alone, in any language, and never a number, a tag or an attack', () => {
    expect(bareWords(['52,53&!53,0-3attack,4hp,0*,cp63-80,hp20&!galar&!shiny&!@special&!#&!#sieve&buddy0&!@3fire&53,mega0', 'age0-2&!Shiny'])).toEqual(['galar', 'shiny']);
    expect(bareWords(['!caramelo++&!doce gg&!きょだいまっくす&cp-1449,cp1501-'])).toEqual(['caramelo++', 'doce gg', 'きょだいまっくす']);
  });
});

describe('the question about tags', () => {
  it('names every such word in the strings, before they are copied', () => {
    expect(listed()).toEqual(bareWords(pieces()));
    for (const w of ['shadow', 'adventureeffect', 'candyxl', 'locationbackground', 'galar', 'alola']) expect(listed(), listed().join()).toContain(w);
    expect($('#tag-names').compareDocumentPosition($('.piece')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('is not asked again once answered, but for a word that was not in the strings then', async () => {
    $('#tags-ok').click();
    await settle();
    expect(document.querySelector('#tag-names')).toBeNull();
    expect(JSON.parse(localStorage.getItem('ivsieve-tag-names-ok')!)).toContain('shadow');
    tick($<HTMLInputElement>('[data-guard-on="!traded"]'), true);
    await settle();
    expect(listed()).toEqual(['traded']);
    expect($('#tag-names').textContent).toContain('with this name');
  });
});
