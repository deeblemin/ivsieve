/** Species names in the game language: shown and searched, never used by the strings. */
import { afterAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import raw from '../../src/data/species.json';
import { PICKABLE, SPECIES, bothNames, displayName, sameStatsName, type Names } from '../../src/data';
import { loadNames, fold, regionFirst, withMegas } from '../../src/app/localNames';
import { byId, findSpecies, plan, searchSpecies } from '../../src/app/plan';
import { example, rule } from '../../src/app/state';

const ROWS_FOR_TEST = raw as { id: string; name: string; dex: number }[];
const dir = new URL('../../src/data/names/', import.meta.url);
const sp = (id: string) => byId.get(id)!;
afterAll(() => loadNames('english'));

describe('the names files', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  it('cover the game languages that can be chosen', () => {
    expect(files.length).toBe(14);
  });
  it('name nearly every species, with no empty names or private-use characters', () => {
    for (const f of files) {
      const n = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Names;
      const all = [...Object.values(n.b), ...Object.values(n.w), ...Object.values(n.l)];
      expect(all.every((v) => v.trim() !== '' && !/[\ue000-\uf8ff]/.test(v)), f).toBe(true);
      const named = ROWS_FOR_TEST.filter((r) => n.w[r.id] || (n.b[r.dex] && (n.l[r.id] || !/\)$/.test(r.name) || r.id === 'mime_jr')));
      expect(named.length / ROWS_FOR_TEST.length, f).toBeGreaterThan(0.95);
    }
  });
});

const MEGAS = PICKABLE.filter((x) => x.mega);
describe('Megas in the game language', () => {
  it('there are some', () => expect(MEGAS.length).toBeGreaterThan(60));
  const langs = readdirSync(dir).map((f) => /^names-(\w+)\.json$/.exec(f)![1]);
  it.each(langs)('every one has a name with its own species name in it, and is found by it: %s', async (lang) => {
    await loadNames(lang);
    const file = JSON.parse(readFileSync(new URL(`names-${lang}.json`, dir), 'utf8')) as Names;
    for (const s of MEGAS) {
      const name = displayName(s);
      expect(name, s.id).not.toBe(s.name);
      if (file.w[s.id]) expect(name).toBe(file.w[s.id]); // the game's own name always wins
      else expect(name, s.id).toContain(file.b[s.dex]);
      expect(findSpecies(name)?.id, name).toBe(s.id);
      expect(findSpecies(s.name)?.id).toBe(s.id);
    }
  });
  it.each(langs)('every species is found by the name shown for it, never another: %s', async (lang) => {
    await loadNames(lang);
    expect(PICKABLE.filter((s) => findSpecies(displayName(s)) !== s).map((s) => s.id)).toEqual([]);
  });
  it('makes the names the game already has, when they are left out', () => {
    const file = JSON.parse(readFileSync(new URL('names-german.json', dir), 'utf8')) as Names;
    const { charizard_mega_x: x, venusaur_mega: v, ...w } = file.w;
    expect(withMegas({ ...file, w }).w).toMatchObject({ charizard_mega_x: x, venusaur_mega: v });
    expect(withMegas({ ...file, w: {} }).w).toEqual({}); // nothing to learn from: English
  });
});

describe('names in the game language', () => {
  it('shows French names, forms named together included, and keeps English where the game has none', async () => {
    await loadNames('french');
    expect(displayName(sp('azumarill'))).toBe('Azumarill');
    expect(displayName(sp('medicham'))).toBe('Charmina');
    expect(displayName(sp('wormadam_plant'))).toBe('Cheniselle (Cape Plante, Cape Sable & Cape Déchet)');
    expect(sameStatsName(SPECIES.find((s) => s.id === 'wormadam_plant')!, sp('wormadam_plant'))).toBe('Cheniselle (Cape Plante & Cape Sable)');
    expect(bothNames(sp('medicham'))).toBe('Charmina · Medicham');
    expect(displayName(sp('clefable_mega'))).toBe('Méga-Mélodelfe'); // named like the others, whether or not the game text has it yet
    expect(bothNames(sp('clefable_mega'))).toBe('Méga-Mélodelfe · Clefable (Mega)');
  });
  it('finds species by either name, or both as shown', () => {
    expect(findSpecies('Charmina')).toBe(sp('medicham'));
    expect(findSpecies('charmina')).toBe(sp('medicham'));
    expect(findSpecies('Medicham')).toBe(sp('medicham'));
    expect(findSpecies('Charmina · Medicham')).toBe(sp('medicham'));
    expect(searchSpecies('charm')[0]).toBe(sp('medicham'));
    expect(searchSpecies('medic')[0]).toBe(sp('medicham'));
    expect(searchSpecies('Ossatueur (forme d alola)')).toContain(sp('marowak_alolan'));
  });
  it('labels the strings with the shown name, and the strings themselves stay the same', async () => {
    const st = { ...example(), lang: 'french', targets: [{ species: 'medicham', family: true, rules: [rule('great')] }] };
    const fr = plan(st).entries[0];
    await loadNames('english');
    const en = plan(st).entries[0];
    expect(fr.label).toBe('Charmina');
    expect(en.label).toBe('Medicham');
    expect(fr.names![307]).toBe('Méditikka');
    expect({ ...fr, label: '', names: {} }).toEqual({ ...en, label: '', names: {} });
  });
  it('searches Japanese in hiragana or katakana, and Korean as typed', async () => {
    await loadNames('japanese');
    expect(findSpecies('チャーレム')).toBe(sp('medicham'));
    expect(findSpecies('ちゃーれむ')).toBe(sp('medicham'));
    expect(searchSpecies('ミノマ')[0]).toBe(sp('wormadam_plant'));
    await loadNames('korean');
    expect(searchSpecies('요가램')[0]).toBe(sp('medicham'));
    expect(fold('ＡＢＣ')).toBe('abc');
  });
  it.each([
    ['spanish', ['Slowbro de Galar', 'slowbro galar', 'Nidoran hembra'], ['slowbro_galarian', 'slowbro_galarian', 'nidoran_female']],
    ['french', ['Ossatueur d’Alola'], ['marowak_alolan']],
    ['thai', ['ชาเรม', 'ยาโดรัน กาลาร์'], ['medicham', 'slowbro_galarian']],
    ['hindi', ['मेडीचैम', 'गलार स्लोब्रो'], ['medicham', 'slowbro_galarian']],
    ['japanese', ['ガラルヤドラン', 'カプコケコ', 'カプ・コケコ'], ['slowbro_galarian', 'tapu_koko', 'tapu_koko']],
  ])('finds names as players say them: %s', async (lang, typed, ids) => {
    await loadNames(lang);
    expect(typed.map((x) => findSpecies(x)?.id)).toEqual(ids);
  });
  it('names every regional form with its region first, in the languages that label it "... form"', async () => {
    for (const [lang, want] of [['german', 'Galar Lahmus'], ['korean', '가라르 야도란'], ['spanish', 'Slowbro de Galar']]) {
      await loadNames(lang);
      expect(regionFirst(displayName(sp('slowbro_galarian')))).toBe(want);
    }
    expect(regionFirst('Slowbro (Forma de Galar) 2')).toBeNull(); // the label is not the end of the name
  });
  it('never matches on the few plain letters inside a name in another script', async () => {
    await loadNames('japanese');
    expect(searchSpecies('ポリゴンZ')[0]).toBe(sp('porygon_z'));
    await loadNames('english');
    expect(searchSpecies('ポリゴンZ')).toEqual([]);
  });
  it('goes back to English names', async () => {
    await loadNames('english');
    expect(displayName(sp('medicham'))).toBe('Medicham');
    expect(findSpecies('Charmina')).toBeUndefined();
  });
});
