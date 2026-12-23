// @vitest-environment jsdom
/** Armored Mewtwo is a pick of its own: no Mega prompts, and a reason when the Costume protection keeps every one. */
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeState, example, rule } from '../../src/app/state';
import { $, boot, pieces, settle, tick } from './setup';

beforeAll(() => boot(`#s=${encodeState({ ...example(), targets: [{ species: 'mewtwo_armored', family: true, rules: [rule('great')] }] })}`), 60_000);

describe('Armored Mewtwo', () => {
  it('says why nothing is selected while costumes are protected', () => {
    expect($('#result').textContent).toMatch(/can't select any Mewtwo \(Armored\): every one counts as a costume in the game, and you protect Costume Pokémon\. To sort them, turn off Costume/);
  });
  it('is sorted once they are not, with nothing about Megas or forms sorted together', async () => {
    tick($<HTMLInputElement>('[data-guard="!costume"]'), false);
    await settle();
    expect(pieces().join()).toMatch(/^150&costume&/);
    expect($('#result').textContent).not.toMatch(/can't select any|two Megas/);
    expect($('[data-fam="0"]').textContent).not.toMatch(/Mega|can't tell/);
  });
});
