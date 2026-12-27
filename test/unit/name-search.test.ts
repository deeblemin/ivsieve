/** Names as people type them: a slip or a shorthand must lead to the species meant, never quietly to another one. */
import { afterAll, describe, expect, it } from 'vitest';
import { PICKABLE } from '../../src/data';
import { CONFIDENT, byId, findSpecies, searchScored, searchSpecies, splitShadow } from '../../src/app/plan';
import { loadNames } from '../../src/app/localNames';

afterAll(() => loadNames('english'));
const id = (typed: string) => findSpecies(typed)?.id;
const score = (typed: string, of: string) => searchScored(typed, 2000).find((x) => x.s.id === of)?.score;

describe('a whole name', () => {
  it('is that species, for every one, however it is cased and with spaces around it', () => {
    for (const s of PICKABLE) for (const typed of [s.name, s.name.toUpperCase(), ` ${s.name.toLowerCase()} `]) expect(findSpecies(typed)?.id, typed).toBe(s.id);
    for (const s of PICKABLE.filter((_, i) => i % 10 === 0)) expect(searchScored(s.name)[0], s.name).toMatchObject({ score: 0 });
  });
  it('may have its region first or last, in short, or as Spanish and Portuguese say it', () => {
    for (const [short, form] of [['alola', 'Alolan'], ['hisui', 'Hisuian'], ['paldea', 'Paldean'], ['galar', 'Galarian']]) {
      const some = PICKABLE.filter((s) => s.name.endsWith(` (${form})`));
      expect(some.length, form).toBeGreaterThan(0);
      for (const s of some) {
        const base = s.name.replace(/ \(.*/, '');
        for (const typed of [`${short} ${base}`, `${base} ${short}`, `${form} ${base}`, `${base} de ${short}`]) expect(id(typed), typed).toBe(s.id);
      }
    }
  });
  it('may be a nickname', () => {
    expect(['ttar', 'dnite', 'mence', 'chomp', 'ggross'].map(id)).toEqual(['tyranitar', 'dragonite', 'salamence', 'garchomp', 'metagross']);
  });
  it('is not found from what is no name', () => {
    expect(['constructor', 'toString', 'valueOf', '__proto__'].map((x) => [id(x), searchScored(x).filter((m) => m.score <= CONFIDENT)])).toEqual(Array(4).fill([undefined, []])); // words every object knows
    expect(['', '  ', '-', '()', 'de', '184', 'shadow', 'medi', 'medichm', 'zubat and'].map(id)).toEqual(Array(10).fill(undefined));
  });
  it('may have "Shadow" beside it, in brackets too', () => {
    expect(['Shadow Medicham', 'medicham shadow', 'Medicham (Shadow)', 'shadow - medicham', ' SHADOW  medicham '].map(id)).toEqual(Array(5).fill('medicham'));
    expect(splitShadow('Stunfisk (Galarian) (Shadow)')).toEqual({ name: 'Stunfisk (Galarian)', shadow: true });
    expect(splitShadow('shadowy')).toEqual({ name: 'shadowy', shadow: false });
  });
});

describe('a Pokédex number', () => {
  it('finds all of that number and nothing else', () => {
    for (const dex of [1, 25, 184, 487]) {
      const got = searchSpecies(String(dex), 2000);
      expect(got.map((s) => s.id).sort(), String(dex)).toEqual(PICKABLE.filter((s) => s.dex === dex).map((s) => s.id).sort());
    }
  });
});

describe('a slip', () => {
  /** Every name of one word, without its form. */
  const words = PICKABLE.filter((s) => /^[A-Z][a-z]+$/.test(s.name));
  it('of two letters swapped, one left out, one too many or one wrong still finds the species', () => {
    expect(words.length).toBeGreaterThan(500);
    words.forEach((s, i) => {
      const n = s.name.toLowerCase(), at = 1 + (i % (n.length - 2)); // somewhere after the first letter
      if (n.length < 5) return;
      const slips = [n.slice(0, at) + n[at + 1] + n[at] + n.slice(at + 2), n.slice(0, at) + n.slice(at + 1), n.slice(0, at) + n[at] + n.slice(at), `${n.slice(0, at)}q${n.slice(at + 1)}`];
      const typed = slips[Math.floor(i / 7) % 4]; // one kind each, as every search goes through all names
      expect(score(typed, s.id), `${typed} for ${s.name}`).toBeLessThanOrEqual(CONFIDENT); // close enough for Enter to pick
    });
  });
  it('counts as one when two letters are swapped, and two slips are only offered', () => {
    expect(['azumraill', 'azumarlil', 'azumarll', 'azumarilll', 'azumarqll'].map((q) => score(q, 'azumarill'))).toEqual(Array(5).fill(5));
    expect(['azmuarlil', 'azumqrlil', 'zaumarlil'].map((q) => score(q, 'azumarill'))).toEqual([6, 6, 7]);
    expect(score('amuzarill', 'azumarill')).toBe(6); // letters swapped that aren't side by side are two
  });
  it('is allowed by length: none in 3 letters, one from 4, two from 7', () => {
    expect([score('abr', 'abra'), score('abx', 'abra')]).toEqual([1, undefined]);
    expect([score('abrq', 'abra'), score('aqrq', 'abra')]).toEqual([5, undefined]);
    expect([score('medqqh', 'medicham'), score('medqqha', 'medicham')]).toEqual([undefined, 6]);
    expect(score('medqqqa', 'medicham')).toBeUndefined();
  });
  it('is measured against the start of the name while it is being typed', () => {
    expect(score('azmua', 'azumarill')).toBe(5);
    expect(score('chraiz', 'charizard')).toBe(5);
  });
  it('gives a close name before a loose one, and shorter names first', () => {
    expect(searchSpecies('mew').slice(0, 2).map((s) => s.id)).toEqual(['mew', 'mewtwo']);
    expect(searchSpecies('porgyon2')[0].id).toBe('porygon2');
    const all = searchScored('char', 2000).map((x) => x.score);
    expect(all).toEqual([...all].sort((a, b) => a - b));
  });
  it('letters left out all along are matched last, from 3 letters on', () => {
    expect([score('pdg', 'pidgey'), score('pd', 'pidgey')]).toEqual([8, undefined]);
    expect(score('dgy', 'pidgey')).toBeUndefined(); // another first letter
  });
});

describe('names in the game language', () => {
  const ranks = (typed: string) => searchScored(typed, 2000).filter((x) => x.score <= 3).map((x) => [x.s.id, x.score]);
  it('match whole, then from the start, then a later word, then inside', async () => {
    await loadNames('german');
    expect(ranks('meditalis')).toContainEqual(['medicham', 0]);
    expect(ranks('medital')).toContainEqual(['medicham', 1]);
    expect(ranks('edital')).toContainEqual(['medicham', 3]);
    expect(ranks('galar-form').length).toBeGreaterThan(5);
    expect(ranks('galar-form').every(([x]) => byId.get(x as string)!.name.includes('Galar'))).toBe(true);
    expect(ranks('form')).toContainEqual(['slowbro_galarian', 2]);
    expect(ranks('form').map(([x]) => x)).not.toContain('azumarill');
    expect(searchScored('   ')).toEqual([]);
  });
  it('match without the spaces and dots some are written with', async () => {
    await loadNames('japanese');
    expect(ranks('カプコケ')).toContainEqual(['tapu_koko', 3]);
    expect(ranks('カプ・コケコ')).toContainEqual(['tapu_koko', 0]);
  });
  it('understand the language\'s own word for Shadow, until another language is chosen', async () => {
    await loadNames('german');
    expect(id('Crypto Meditalis')).toBe('medicham');
    await loadNames('english');
    expect(id('Crypto Medicham')).toBeUndefined();
    expect(searchScored('meditalis').filter((x) => x.s.id === 'medicham' && x.score <= CONFIDENT)).toEqual([]);
  });
});
