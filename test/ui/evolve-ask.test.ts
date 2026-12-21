// @vitest-environment jsdom
/** Sorting for a species that can still evolve: a note under its name, and strings wait for a tap when it can't reach
 * the league's cap (most players then mean its evolution). */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, type } from './setup';

const sp = () => $<HTMLInputElement>('#sp-0');
beforeAll(async () => { await boot(); }, 60_000);

describe('a species that can still evolve', () => {
  it('names its evolutions under the species, with a button for each', async () => {
    type(sp(), 'Charcadet');
    await settle();
    expect($('[data-evo="0"]').textContent).toContain("Charcadet evolves into Armarouge or Ceruledge. Spreads below use Charcadet's own stats.");
    expect($$('[data-evo="0"] [data-evo-to]').map((b) => b.textContent)).toEqual(['Use Armarouge', 'Use Ceruledge']);
    expect($('[data-evo="0"] [data-evo-all]').textContent).toBe('Add all 2');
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
    expect(document.activeElement).toBe(sp());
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
    expect($$('[data-evo="0"] button').map((b) => b.textContent)).toEqual(['Add all 8']);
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
    expect(document.activeElement).toBe(sp());
    expect(pieces().length).toBeGreaterThan(0);
    for (let i = 7; i > 0; i--) { $<HTMLButtonElement>(`[data-del="${i}"]`).click(); await settle(); }
  });
  it('is offered where the strings wait too', async () => {
    type(sp(), 'Bagon');
    await settle();
    expect($$('#result button').map((b) => b.textContent)).toEqual(['Sort for Salamence', 'Sort for Salamence (Mega)', 'Sort for Shelgon', 'Sort for all 3', 'Use Bagon anyway']);
  });
  it('offers the Megas of its evolutions next to them', async () => {
    type(sp(), 'Charmander');
    await settle();
    expect($('[data-evo="0"]').textContent).toContain('Sorting for an evolution or its Mega?');
    expect($$('[data-evo="0"] button').map((b) => b.textContent)).toEqual(['Use Charizard', 'Use Charizard (Mega X)', 'Use Charizard (Mega Y)', 'Use Charmeleon', 'Add all 4']);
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
    expect($('[data-fam="0"]').textContent).toContain("Only females evolve into Froslass, but both are judged by its IVs. Snorunt can also become Glalie. Its best IVs for that aren't protected unless you add it.");
    $<HTMLButtonElement>('[data-evo-add="0|glalie"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Froslass', 'Glalie']);
    expect($('[data-fam="0"] [data-evo-add="0|glalie"]')).toBeNull(); // on the list now
    expect(document.activeElement).toBe($('#sp-1'));
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
  });
});

describe('what it evolves from', () => {
  it('is judged by its IVs, so the note offers to add it, to keep its own best', async () => {
    type(sp(), 'Salamence');
    await settle();
    expect($('[data-fam="0"]').textContent).toContain("Shelgon and Bagon are judged by Salamence's IVs, not their own. To keep their best IVs for using them unevolved, add them.");
    $<HTMLButtonElement>('[data-evo-add="0|shelgon"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence', 'Shelgon']);
    expect($('[data-fam="0"]').textContent).toContain("Bagon is judged by Salamence's IVs, not its own.");
    expect($('[data-evo="1"]').textContent).toBe("Shelgon evolves into Salamence, also on your list. Spreads below use Shelgon's own stats.");
    expect($('[data-evo="1"] button')).toBeNull();
    // Bagon can't reach the cap, but with both its evolutions listed too it's clearly meant as it is: no tap needed.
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
    expect($('[data-fam="0"]').textContent).toContain("Salamence, Shelgon and Bagon are ranked by Salamence (Mega)'s stats, not their own. To keep their own best IVs, add them.");
    $<HTMLButtonElement>('[data-evo-add="0|salamence"]').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Salamence (Mega)', 'Salamence']);
    expect($('[data-fam="0"]').textContent).toContain("Shelgon and Bagon are ranked by Salamence (Mega)'s stats");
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
    expect($('[data-evo="0"]').textContent).toContain("Wobbuffet's best is CP 1,174 (level 51, best buddy), under Great League's 1,500 cap");
    expect(pieces().length).toBeGreaterThan(0);
  });
});
