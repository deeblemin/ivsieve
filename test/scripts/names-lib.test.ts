/** Species names in each game language, from the game's text: which text names each row, and how. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { caseLike, gameForms, nameKeys, namesFor, nameOf } from '../../scripts/names-lib.mjs';

type Row = { id: string; name: string; dex: number };
const rows: Row[] = [
  { id: 'azumarill', name: 'Azumarill', dex: 184 },
  { id: 'giratina_altered', name: 'Giratina (Altered)', dex: 487 },
  { id: 'kyurem_black', name: 'Kyurem (Black)', dex: 646 },
  { id: 'wormadam_plant', name: 'Wormadam (Plant)', dex: 413 },
  { id: 'marowak_alolan', name: 'Marowak (Alolan)', dex: 105 },
  { id: 'growlithe_hisuian', name: 'Growlithe (Hisuian)', dex: 58 },
  { id: 'tauros_aqua', name: 'Tauros (Aqua)', dex: 128 },
  { id: 'charizard_mega_x', name: 'Charizard (Mega X)', dex: 6 },
  { id: 'clefable_mega', name: 'Clefable (Mega)', dex: 36 },
  { id: 'mime_jr', name: 'Mime (Jr)', dex: 439 },
  { id: 'nidoran_female', name: 'Nidoran Female', dex: 29 },
  { id: 'indeedee_female', name: 'Indeedee (Female)', dex: 876 },
  { id: 'pikachu_libre', name: 'Pikachu (Libre)', dex: 25 },
];
const gm = ['GIRATINA_ALTERED', 'KYUREM_BLACK', 'WORMADAM_PLANT', 'MAROWAK_ALOLA', 'GROWLITHE_HISUIAN', 'TAUROS_PALDEA_AQUA', 'INDEEDEE_FEMALE', 'PIKACHU_LIBRE']
  .map((f) => ({ templateId: `V0000_POKEMON_${f}`, data: { pokemonSettings: {} } }));
const dexOf: Record<string, number> = { GIRATINA: 487, KYUREM: 646, WORMADAM: 413, MAROWAK: 105, GROWLITHE: 58, TAUROS: 128, INDEEDEE: 876, PIKACHU: 25 };
for (const t of gm) t.templateId = t.templateId.replace('V0000', `V${String(dexOf[t.templateId.split('_POKEMON_')[1].split('_')[0]]).padStart(4, '0')}`);

const base: Record<number, [string, string]> = { 184: ['Azumarill', 'Azumarill'], 487: ['Giratina', 'Giratina'], 646: ['Kyurem', 'Kyurem'], 413: ['Wormadam', 'Cheniselle'], 105: ['Marowak', 'Ossatueur'], 58: ['Growlithe', 'Caninos'], 128: ['Tauros', 'Tauros'], 6: ['Charizard', 'Dracaufeu'], 36: ['Clefable', 'Mélodelfe'], 439: ['Mime Jr.', 'Mime Jr.'], 29: ['Nidoran♀', 'Nidoran♀'], 876: ['Indeedee', 'Wimessir'], 25: ['Pikachu', 'Pikachu'] };
const text = (k: 0 | 1, extra: Record<string, [string, string]>) => new Map<string, string>([
  ...Object.entries(base).map(([d, v]) => [`pokemon_name_${String(d).padStart(4, '0')}`, v[k]] as [string, string]),
  ...Object.entries(extra).map(([key, v]) => [key, v[k]] as [string, string]),
]);
const extra: Record<string, [string, string]> = {
  form_giratina_altered: ['Altered Forme', 'Forme Alternative'],
  form_kyurem_black: ['Black Kyurem', 'Kyurem Noir'],
  form_plant_cloak: ['Plant Cloak', 'Cape Plante'],
  alola_pokedex_header: ['Alolan Form', 'Forme d’Alola'],
  hisuian_pokedex_header: ['HISUIAN FORM', 'FORME DE HISUI'],
  paldean_pokedex_header: ['Paldean Form', 'Forme de Paldea'],
  form_paldea_aqua: ['Aqua Breed', 'Race Aquatique'],
  pokemon_name_0006_0002: ['Mega Charizard X', 'Méga-Dracaufeu X'],
  form_female: ['Female', 'Femelle'],
};

describe('species names from the game text', () => {
  const { keys, missing } = nameKeys(rows, gameForms(gm), text(0, extra));
  const fr = namesFor(rows, keys, text(1, extra));
  const name = (id: string) => nameOf(rows.find((r) => r.id === id), fr);

  it('names each form the way the game does', () => {
    expect(name('azumarill')).toBe('Azumarill');
    expect(name('giratina_altered')).toBe('Giratina (Forme Alternative)');
    expect(name('kyurem_black')).toBe('Kyurem Noir'); // the game names this form whole
    expect(name('wormadam_plant')).toBe('Cheniselle (Cape Plante)');
    expect(name('marowak_alolan')).toBe('Ossatueur (Forme d’Alola)');
    expect(name('growlithe_hisuian')).toBe('Caninos (Forme de Hisui)'); // the game writes this header in capitals
    expect(name('tauros_aqua')).toBe('Tauros (Race Aquatique)');
    expect(name('charizard_mega_x')).toBe('Méga-Dracaufeu X');
    expect(name('mime_jr')).toBe('Mime Jr.');
    expect(name('nidoran_female')).toBe('Nidoran♀');
    expect(name('indeedee_female')).toBe('Wimessir (Femelle)');
  });

  it('leaves rows the game text doesn\'t name in English, and lists them', () => {
    expect(missing).toEqual(['clefable_mega', 'pikachu_libre']);
    expect(name('clefable_mega')).toBeUndefined();
    expect(name('pikachu_libre')).toBeUndefined();
  });

  it('leaves out a form whose label is missing in one language, rather than mixing languages', () => {
    const partial = namesFor(rows, keys, text(1, { ...extra, form_plant_cloak: ['Plant Cloak', ''] }));
    expect(nameOf(rows.find((r) => r.id === 'wormadam_plant'), partial)).toBeUndefined();
  });

  it('leaves two species with the same name in one language in English, so neither is taken for the other', () => {
    const same = namesFor(rows, keys, new Map([...text(1, extra), ['pokemon_name_0184', 'Same'], ['pokemon_name_0105', 'Same']]));
    expect(same.b).not.toHaveProperty('184');
    expect(same.b).not.toHaveProperty('105');
    expect(Object.keys(same.b).length).toBeGreaterThan(0);
  });

  it('cases an all-capitals header like the other region headers of its language', () => {
    expect(caseLike('FORMA DE HISUI', 'Forma de Paldea')).toBe('Forma de Hisui');
    expect(caseLike('HISUI-FORM', 'Paldea-Form')).toBe('Hisui-Form');
    expect(caseLike('ГИСУЙСКАЯ ФОРМА', 'Пальдейская Форма')).toBe('Гисуйская Форма');
    expect(caseLike('HİSUİ FORMU', 'Paldea Formu', 'tr')).toBe('Hisui Formu');
    expect(caseLike('ヒスイのすがた', 'パルデアのすがた')).toBe('ヒスイのすがた');
    expect(caseLike('Forme de Galar', 'Forme de Paldea')).toBe('Forme de Galar');
  });

  it('leaves a species or region header without text in English, in one language or in all', () => {
    const some = rows.filter((r) => ['azumarill', 'marowak_alolan', 'giratina_altered'].includes(r.id)), without = (...gone: string[]) => new Map([...text(0, extra)].filter(([k]) => !gone.includes(k)));
    const ghost = { id: 'later_species', name: 'Later', dex: 1999 };
    const all = nameKeys([ghost, ...some], gameForms(gm), without('alola_pokedex_header'));
    expect(all.missing).toEqual(['later_species', 'marowak_alolan']);
    expect(Object.keys(all.keys)).toEqual(['azumarill', 'giratina_altered']);
    expect(namesFor([ghost, ...some], nameKeys(some, gameForms(gm), text(0, extra)).keys, without('pokemon_name_0184'))).toMatchObject({ b: { 105: 'Marowak', 487: 'Giratina' }, w: {} });
    expect(namesFor(some, keys, without('pokemon_name_0184')).b).not.toHaveProperty('184');
  });

  it('takes forms only from the game\'s Pokémon, each under its number', () => {
    const forms = gameForms([...gm, { templateId: 'V0487_POKEMON_GIRATINA_ORIGIN', data: { pokemonSettings: {} } }, { templateId: 'V0487_POKEMON_FAKE', data: {} }, { templateId: 'BADGE_487', data: { pokemonSettings: {} } }, {}]);
    expect([...forms.get(487)].sort()).toEqual(['GIRATINA_ALTERED', 'GIRATINA_ORIGIN']);
    expect(forms.size).toBe(8);
  });
});
