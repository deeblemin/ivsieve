// @vitest-environment jsdom
/** Sorting for a species that can still evolve: a note under its name, and strings wait for a tap when it can't reach
 * the league's cap (most players then mean its evolution). */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, type } from './setup';

const sp = () => $<HTMLInputElement>('#sp-0');
beforeAll(async () => { await boot(); });

describe('a species that can still evolve', () => {
  it('names its evolutions under the species, with a button for each', async () => {
    type(sp(), 'Charcadet');
    await settle();
    expect($('[data-evo="0"]').textContent).toContain("Charcadet evolves into Armarouge or Ceruledge. The IVs below use Charcadet's own stats.");
    expect($$('[data-evo="0"] [data-evo-to]').map((b) => b.textContent)).toEqual(['Use Armarouge', 'Use Ceruledge']);
    expect($('[data-evo="0"] [data-evo-all]').textContent).toBe('Sort for all 2');
    expect(sp().getAttribute('aria-describedby')).toContain('evo-0');
  });
  it("holds the strings back when it can't reach the cap", () => {
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain("Charcadet can't reach Great League's 1,500 cap: its best is CP 838 (level 51, best buddy).");
    expect($$('#result button').map((b) => b.textContent)).toEqual(['Sort for Armarouge', 'Sort for Ceruledge', 'Sort for all 2', 'Use Charcadet anyway']);
  });
  it('switches to an evolution, keeping the spreads', async () => {
    $<HTMLButtonElement>('#result [data-evo-to="0|ceruledge"]').click();
    await settle();
    expect(sp().value).toBe('Ceruledge');
    expect(document.activeElement).toBe($('#card-h-0')); // not the species box, which would select its text
    expect($('.card h3').textContent).toBe('Ceruledge');
    expect(pieces().length).toBeGreaterThan(0);
    expect($('[data-evo="0"]').textContent).toBe('');
  });
  it('shows the strings once asked to use it anyway, and remembers that on this device', async () => {
    type(sp(), 'Charcadet');
    await settle();
    expect(pieces()).toEqual([]);
    $<HTMLButtonElement>('[data-evo-ok="0"]').click();
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem('ivsieve-under-cap-ok')!)).toContain('charcadet|great');
  });
  it('asks again for a league not confirmed yet', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click();
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain("can't reach Ultra League's 2,500 cap");
    expect($('#result').textContent).not.toContain('Great League');
  });
  it('names many evolutions without buttons, and offers to choose one', async () => {
    type(sp(), 'Eevee');
    await settle();
    expect($('[data-evo="0"]').textContent).toContain('Eevee evolves into 8 Pokémon (Vaporeon, Jolteon');
    expect($$('[data-evo="0"] button').map((b) => b.textContent)).toEqual(['Sort for all 8']);
    $<HTMLButtonElement>('[data-evo-pick="0"]').click();
    expect(document.activeElement).toBe(sp());
  });
});

describe('sorting for all its evolutions at once', () => {
  it('puts a card for each evolution in its place, with the same spreads, each covering it', async () => {
    type(sp(), 'Eevee');
    await settle();
    $<HTMLButtonElement>('[data-evo-all="0"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Vaporeon', 'Jolteon', 'Flareon', 'Espeon', 'Umbreon', 'Leafeon', 'Glaceon', 'Sylveon']);
    expect($$<HTMLInputElement>('input[data-k="family"]').every((c) => c.checked)).toBe(true);
    expect($$('.card').every((c) => c.querySelectorAll('[data-league]').length > 0)).toBe(true);
    expect(document.activeElement).toBe($('#card-h-0'));
    expect(pieces().length).toBeGreaterThan(0);
    for (let i = 7; i > 0; i--) { $<HTMLButtonElement>(`[data-del="${i}"]`).click(); await settle(); }
  });
  it('is offered where the strings wait too', async () => {
    type(sp(), 'Bagon');
    await settle();
    expect($$('#result button').map((b) => b.textContent)).toEqual(['Sort for Salamence', 'Sort for Salamence (Mega)', 'Sort for Shelgon', 'Sort for all 3, with Megas', 'Use Bagon anyway']);
  });
  it('offers the Megas of its evolutions next to them', async () => {
    type(sp(), 'Charmander');
    await settle();
    expect($('[data-evo="0"]').textContent).toContain('Sorting for an evolution or its Mega?');
    expect($$('[data-evo="0"] button').map((b) => b.textContent)).toEqual(['Use Charizard', 'Use Charizard (Mega X)', 'Use Charizard (Mega Y)', 'Use Charmeleon', 'Sort for all 4, with Megas']);
    $<HTMLButtonElement>('[data-evo-all="0"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Charizard', 'Charizard (Mega X)', 'Charizard (Mega Y)', 'Charmeleon']);
    for (let i = 3; i > 0; i--) { $<HTMLButtonElement>(`[data-del="${i}"]`).click(); await settle(); }
    type(sp(), 'Bagon');
    await settle();
  });
});

describe('another evolution of what it evolves from', () => {
  it('is named under the family option, with a way to add it', async () => {
    type(sp(), 'Froslass');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain("Only female Snorunt evolve into Froslass, and male ones are judged as Froslass too, so a few more stay for you to check. Froslass's best IVs as Froslass (Mega) aren't protected unless you add it. Snorunt can also become Glalie. Its best IVs for that or its Mega aren't protected unless you add them.");
    expect($$('[data-fam="0"] button').map((b) => b.textContent)).toEqual(['Add Snorunt', 'Add Froslass (Mega)', 'Add Glalie', 'Add Glalie (Mega)', 'Add all 3']);
    expect($('[data-fam="0"] .as-is').textContent).toContain('Snorunt is ranked as Froslass, not as itself.');
    $<HTMLButtonElement>('[data-evo-add="0|glalie"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Froslass', 'Glalie']);
    expect($('[data-fam="0"] [data-evo-add="0|glalie"]')).toBeNull(); // on the list now
    expect(document.activeElement).toBe($('[data-evo-add="0|snorunt"]')); // the next Add button, for adding more
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
  });
});

describe('what it evolves from', () => {
  it('is ranked as it, so the note offers to add it, to keep its own best', async () => {
    type(sp(), 'Salamence');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain("Also covers Shelgon and Bagon: they keep their IVs when they evolve. Shelgon and Bagon are ranked as Salamence, not as themselves. To keep their own best IVs, for using them as they are, add them. Salamence's best IVs as Salamence (Mega) aren't protected unless you add it.");
    $<HTMLButtonElement>('[data-evo-add="0|shelgon"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence', 'Shelgon']);
    expect($('[data-fam="0"]').textContent).toContain("Bagon is ranked as Salamence, not as itself.");
    expect($('[data-evo="1"]').textContent).toBe("Shelgon evolves into Salamence (also on your list), so the IVs below are for Shelgon as it is, with its own stats.");
    expect($('[data-evo="1"] button')).toBeNull();
    // Bagon can't reach the cap, but with its evolutions listed too it's clearly meant as it is: no tap needed.
    $<HTMLButtonElement>('[data-evo-add="0|bagon"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence', 'Bagon', 'Shelgon']);
    expect(pieces().length).toBeGreaterThan(0);
    $<HTMLButtonElement>('[data-del="2"]').click();
    await settle();
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
  });

  it('for a Mega, includes its regular form, ranked by the Mega stats too', async () => {
    type(sp(), 'Salamence (Mega)');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain("Salamence, Shelgon and Bagon are ranked as Salamence (Mega), not as themselves.");
    $<HTMLButtonElement>('[data-evo-add="0|salamence"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence (Mega)', 'Salamence']);
    expect($('[data-fam="0"]').textContent).toContain("Shelgon and Bagon are ranked as Salamence (Mega)");
    expect($('[data-fam="0"] [data-evo-add="0|salamence"]')).toBeNull();
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    type(sp(), 'Salamence');
    await settle();
  });
});

describe("a species that doesn't evolve and can't reach the cap", () => {
  it('gets a note, and its strings show', async () => {
    type(sp(), 'Wobbuffet');
    await settle();
    expect($('#cap-0').textContent).toContain("Wobbuffet's best is CP 1,174 (level 51, best buddy), under the Great League and Ultra League caps"); // one sentence for both
    expect(pieces().length).toBeGreaterThan(0);
  });
});

describe('suggestions after following one', () => {
  it('an added earlier stage is sorted as it is: no prompt, no switch buttons', async () => {
    type(sp(), 'Gardevoir');
    await settle();
    $<HTMLButtonElement>('[data-evo-add="0|kirlia"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Gardevoir', 'Kirlia']);
    // What the card says about its own spreads is the same however it was added: here, that it can't reach the caps.
    expect($('[data-evo="1"]').textContent).toBe("Kirlia evolves into Gardevoir or Gallade (Gardevoir is on your list), so the IVs below are for Kirlia as it is, with its own stats.");
    expect($('#cap-1').textContent).toBe("Kirlia's best is CP 1,106 (level 51, best buddy), under the Great League and Ultra League caps, so its IVs are ranked at its highest level.");
    expect($('[data-evo="1"] button')).toBeNull();
    expect($('.evo-ask')).toBeNull();
    expect(pieces().length).toBeGreaterThan(0);
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
  });
  it('after sorting for all evolutions, does not ask to add back the species they replaced', async () => {
    type(sp(), 'Bagon');
    await settle();
    $<HTMLButtonElement>('#result [data-evo-all="0"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence', 'Salamence (Mega)', 'Shelgon']);
    expect($('[data-fam="0"] [data-evo-add="0|bagon"]')).toBeNull();
    expect($('[data-fam="0"]').textContent).not.toContain('Bagon is ranked');
    for (let i = 2; i > 0; i--) { $<HTMLButtonElement>(`[data-del="${i}"]`).click(); await settle(); }
  });
  it('offers forms the search sorts together once', async () => {
    type(sp(), 'Pichu');
    await settle();
    const uses = $$('[data-evo="0"] button').map((b) => b.textContent);
    expect(uses.filter((u) => u?.startsWith('Use Pikachu'))).toHaveLength(1);
    expect($('[data-evo="0"] p').textContent).toBe('Pichu evolves into Pikachu, then Raichu. The IVs below use Pichu\'s own stats. Sorting for an evolution or its Mega?'); // stage by stage
  });
  it('gives buttons for each evolution and its Mega when there are a few', async () => {
    type(sp(), 'Ralts');
    await settle();
    expect($$('[data-evo="0"] button').map((b) => b.textContent)).toEqual(['Use Gardevoir', 'Use Gardevoir (Mega)', 'Use Gallade', 'Use Gallade (Mega)', 'Use Kirlia', 'Sort for all 5, with Megas']);
  });
  it('offers the Megas of another branch and of the species itself', async () => {
    type(sp(), 'Gardevoir');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain("Kirlia can also become Gallade. Its best IVs for Gallade are among those kept here: add it only to keep others too, for its own moves or matchups. Its best IVs for Gallade (Mega) aren't protected unless you add it.");
    expect($('[data-fam="0"]').textContent).toContain("Gardevoir's best IVs as Gardevoir (Mega) aren't protected unless you add it.");
    expect($$('[data-fam="0"] button').map((b) => b.textContent)).toEqual(['Add Kirlia', 'Add Ralts', 'Add all 2', 'Add Gardevoir (Mega)', 'Add Gallade', 'Add Gallade (Mega)', 'Add all 3']);
  });
  it('names the whole pre-evolution for another branch, and offers each of its forms', async () => {
    type(sp(), 'Mothim');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain('Burmy can also become Wormadam');
    type(sp(), 'Salamence');
    await settle();
  });
});
