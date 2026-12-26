// @vitest-environment jsdom
/** A tag in the game named like a search word breaks that word, and no string can work around it: the page asks once, for each word. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { TYPES } from '../../src/app/translate';
import { $, boot, flush, pause, pieces, settle, tick, type } from './setup';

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
  it('are stars and other terms with digits, but only with "!": a broken term finds less', () => {
    const all = tagRisks(['183,3*,4*,cp10-20&!3*&!4*&!year2020&buddy0,mega0']);
    expect([...all.keys()]).toEqual(['3*', '4*', 'year2020']);
    expect([...all.values()].flatMap((r) => r.finds)).toEqual(['3', '4', 'year2020']); // "#4" finds a tag named "4*"
  });
  it('are numbers left out, as one entry, and types: one by one, or as one entry when all 18 are there', () => {
    expect(risks(['!@1fire&!ghost&!6&52,!99'])).toEqual(['fire', 'ghost', '@number']);
    expect(risks(['52,53&!ghost'])).toEqual(['ghost']);
    const all = tagRisks([`52,53&${TYPES.map((t) => `!@3${t}`).join('&')}&!@special`]);
    expect([...all.keys()]).toEqual(['special', '@type', '@number']); // numbers with the types, so that a new species isn't a new question
    expect([...all.values()].map((r) => Object.assign(document.createElement('p'), { innerHTML: r.html }).textContent)).toEqual(['special', 'any type (such as fairy)', 'any number (such as 52)']);
  });
});

describe('the full list of names to avoid', () => {
  it('has every word the strings can have, for every species and protection, in every game language', async () => {
    const { EVERY_TERM, everyTagRisk } = await import('../../src/app/beforeCopying');
    const { SPECIES, formTerms, lineDex, storageForm } = await import('../../src/data');
    const { GUARD_LABELS, KEEP_STARS, ONLY_SHADOW, OPTIONAL_GUARDS } = await import('../../src/app/state');
    const { LANGUAGES, translate } = await import('../../src/app/i18n');
    const forms = SPECIES.flatMap((x) => [x, storageForm(x)]).flatMap((s) => [...formTerms(s, [s.dex]), ...formTerms(s, lineDex(s))]);
    const canWrite = [...new Set([...forms.flatMap((t) => t.split(',')), ...[...GUARD_LABELS, ...OPTIONAL_GUARDS].map(([t]) => t), ONLY_SHADOW, ...KEEP_STARS])];
    expect(canWrite).toEqual(expect.arrayContaining(['!alola', 'male', '!ghost', '!xs'])); // or this compares nothing
    const finds = (r: Map<string, { finds: string[] }>) => [...r].flatMap(([k, x]) => (k === '@number' ? [k] : x.finds));
    for (const lang of Object.keys(LANGUAGES)) {
      const listed = finds(tagRisks(EVERY_TERM.map((t) => translate(t, lang))));
      expect(finds(tagRisks(canWrite.map((t) => translate(t, lang)))).filter((x) => !listed.includes(x)), lang).toEqual([]);
    }
    // Any new search word goes in WORD_LIST: it is in the list of tag names too, unless it is named here with the reason.
    const { WORD_LIST } = await import('../../src/app/i18n');
    const withNumbers = ['age', 'cp', 'hp', 'attack', 'defense', 'buddy', 'mega'], neverWritten = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const listed = finds(tagRisks(EVERY_TERM.map((t) => translate(t, 'english'))));
    expect(WORD_LIST.map(([w]) => w).filter((w) => !listed.includes(w)).sort()).toEqual([...withNumbers, ...neverWritten].sort());
    for (const w of neverWritten) expect(canWrite.filter((t) => t.replace('!', '') === w)).toEqual([]);
    expect([...everyTagRisk('183&!ghost&!galar').keys()]).toEqual([...everyTagRisk('').keys()]);
    expect([...everyTagRisk('183&!hatched&!year2020').keys()].filter((x) => !everyTagRisk('').has(x))).toEqual(['hatched', 'year2020']); // what the player typed
  });
});

it('the full list follows the game language and the terms typed, with no strings on the page too', async () => {
  const names = () => $('#every-tag-name .names').textContent!;
  const lang = $<HTMLSelectElement>('#o-lang');
  const pick = async (v: string) => { lang.value = v; lang.dispatchEvent(new Event('input', { bubbles: true })); await settle(); };
  await pick('german');
  expect($('#every-tag-name').textContent).toContain('for a game in Deutsch');
  expect(names()).toContain('schillernd');
  expect(names()).not.toContain('shiny');
  expect(document.querySelector('[data-copy]')).toBeNull(); // its words aren't checked yet
  vi.mocked(navigator.clipboard.writeText).mockClear();
  $('#copy-every-tag').click();
  await flush();
  expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0][0]).toContain('#schillernd');
  await pick('english');
  type($<HTMLInputElement>('#o-extra'), '!hatched'); await settle();
  expect(names()).toContain('hatched');
  type($<HTMLInputElement>('#o-extra'), ''); await settle();
  expect(names()).not.toContain('hatched');
});

describe('capitals', () => {
  it('are said with a word of the player\'s own, and not in a language without them', async () => {
    const { capitalsHtml } = await import('../../src/app/beforeCopying');
    const text = (s: string) => Object.assign(document.createElement('p'), { innerHTML: capitalsHtml(tagRisks([s]).values()) }).textContent;
    expect(text('!きょだいまっくす&!oscuro')).toBe('With capitals too: “Oscuro” is just as risky as “oscuro”.');
    expect(text('!きょだいまっくす&!183')).toBe('');
  });
});

describe('the question about tags', () => {
  const copies = () => vi.mocked(navigator.clipboard.writeText).mock.calls.map(([t]) => t);
  it('takes no room until the first Copy', () => {
    expect(document.querySelector('#tag-names')).toBeNull();
    expect($('#every-tag-name .names').textContent).toContain('galar'); // where the words can be read at any time
  });
  it('comes in place of the button tapped, with nothing copied, and names every such word in the strings', async () => {
    $('[data-copy="0"]').click();
    await flush();
    expect(copies()).toEqual([]);
    expect(document.querySelector('[data-copy="0"]')).toBeNull();
    expect(document.activeElement).toBe($('#tag-names'));
    await pause(80);
    expect($('#announce').textContent).toContain('Not copied yet. Do you have a tag in the game with one of these names?'); // focus alone wasn't read (Orca)
    expect($('#tag-names').textContent).toMatch(/^Not copied yet\. Do you have a tag in the game with one of these names\?/);
    expect($('#tag-names').textContent).toMatch(/With capitals too: “([A-Z])([a-z]+)” is just as risky as “[a-z]\2”/);
    expect($('#tag-names').textContent).toContain('even your PvP keepers');
    expect(listed()).toEqual(risks(pieces()));
    for (const w of ['shadow', 'adventureeffect', 'candyxl', 'locationbackground', 'galar', 'alola', 'special', '@type']) expect(listed()).toContain(w);
  });
  it('offers a search for Pokémon with any of those tags, every type in full, and says what it can\'t find', async () => {
    $('#tag-names [data-xcopy]').click();
    await flush();
    const search = copies().pop()!;
    vi.mocked(navigator.clipboard.writeText).mockClear();
    // The game finds every tag that starts with what follows "#" (device test): each risky name has to start with one of them.
    const finds = search.split(',').map((x) => x.replace(/^#/, ''));
    for (const w of [...risks(pieces()).filter((x) => !x.startsWith('@')), ...TYPES, '1', '25', '183', '1025']) expect(finds.some((x) => w.startsWith(x)), w).toBe(true);
    expect(search.length).toBeLessThan(500);
    expect($('#tag-names').textContent).toContain('It misses tags no Pokémon has');
    expect($('[data-tags-ok]')).not.toBeNull(); // still waiting for the answer
  });
  it('links to the full list, which opens it and leaves the settings in the address', () => {
    const at = location.href, q = $<HTMLDetailsElement>('#tags-to-avoid');
    expect(q.open).toBe(false);
    for (const link of document.querySelectorAll<HTMLElement>('a[href="#tags-to-avoid"]')) {
      expect(link.textContent).toBe(q.querySelector('summary')!.textContent);
      q.open = false;
      link.click();
      expect(q.open).toBe(true);
      expect(document.activeElement).toBe(q.querySelector('summary'));
      expect(location.href).toBe(at);
    }
    expect(document.querySelectorAll('a[href="#tags-to-avoid"]')).toHaveLength(2); // in the question at Copy, and in the one about keepers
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
  it('can still be checked later: the question about tag names has a search for all of them', async () => {
    vi.mocked(navigator.clipboard.writeText).mockClear();
    $('#copy-every-tag').click();
    await flush();
    const finds = copies().pop()!.split(',').map((x) => x.replace(/^#/, ''));
    const all = $('#every-tag-name .names').textContent!.split(', ').filter((x) => !x.startsWith('any '));
    expect(all).toEqual(expect.arrayContaining(['shiny', 'traded', 'hisui', 'female', '4*'])); // most of them not in these strings
    for (const w of [...all, ...risks(pieces()).filter((x) => !x.startsWith('@')), ...TYPES, '183']) expect(finds.some((x) => w.startsWith(x)), w).toBe(true);
  });
  it('is asked again for a word that was not in the strings then, and only for that one', async () => {
    tick($<HTMLInputElement>('[data-guard-on="!traded"]'), true);
    await settle();
    $('[data-copy="0"]').click();
    await flush();
    expect(copies()).toEqual([]);
    expect(listed()).toEqual(['traded']);
    expect($('#tag-names').textContent).toContain('with this name');
    expect($('#tag-names').textContent).toContain('“Traded” is just as risky as “traded”');
    expect($('#tag-names').textContent).not.toContain('PvP keepers'); // only a number, or a word for a form, can cost those
  });
});

describe('a browser that translates the page', () => {
  /** The text a translator may change: all but what is marked translate="no". */
  const translatable = (el: Element) => { const c = el.cloneNode(true) as Element; c.querySelectorAll('[translate="no"]').forEach((x) => x.remove()); return c.textContent!; };
  it('leaves alone every tag name to look for, to avoid or to create, and every search', () => {
    // The question is still open, for "traded". Its words also explain the names, so only the names in quotes and lists count.
    for (const box of ['#tag-names', '.stays', '#tags-to-avoid']) expect(translatable($(box))).not.toMatch(/“[^”]+”|\(such as [^)]+\)|#\w/);
    expect(translatable($('#tag-names .names')).trim()).toBe('');
    expect(translatable($('#every-tag-name .names')).replace(/any type|any number|such as|[\s,()]/g, '')).toBe('');
    expect(translatable($('.review'))).not.toMatch(/sieve/i);
  });
  it('still does once a copy button has its own words back', async () => {
    const b = $<HTMLButtonElement>('[data-xcopy="1"]');
    const { tempLabel, restoreLabel } = await import('../../src/app/copyText');
    tempLabel(b, 'Copied ✓');
    restoreLabel(b);
    expect(b.textContent).toBe('Copy #sieve');
    expect(translatable(b)).toBe('Copy ');
  });
});

it('with "3 stars or better", asks about tags named "3*" and "4*", without calling them harmless longer names', async () => {
  tick($<HTMLInputElement>('[data-guard-on="!traded"]'), false);
  tick($<HTMLInputElement>('[data-stars]'), true);
  await settle();
  document.querySelector<HTMLElement>('[data-copy="0"]')?.click(); // or the question is open already
  await flush();
  expect(listed()).toEqual(['3*', '4*']);
  expect($('#tag-names').textContent).toContain("longer names that aren't listed above");
  expect($('#every-tag-name .names').textContent).toContain('3*, 4*');
  vi.mocked(navigator.clipboard.writeText).mockClear();
  $('#tag-names [data-xcopy]').click();
  await flush();
  expect(vi.mocked(navigator.clipboard.writeText).mock.calls.map(([t]) => t)).toEqual(['#3,#4']);
});
