// @vitest-environment jsdom
/** With Favorited or Tagged off, the page must not tell players that a favorite or a tag keeps a Pokémon from these strings. */
import { beforeAll, describe, expect, it } from 'vitest';
import { GUARD_LABELS, encodeState, example, rule } from '../../src/app/state';
import { $, boot, settle, tick, type } from './setup';

const guard = async (term: string, on: boolean) => { tick($<HTMLInputElement>(`[data-guard="${term}"]`), on); await settle(); };
const said = (s: string) => $(s).textContent!.replace(/\s+/g, ' ');
beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'medicham', family: true, rules: [rule('great')] }] })}`);
  await settle();
});

describe('how to keep a Pokémon by hand', () => {
  it('is a tag or a favorite while both are protected', () => {
    expect(said('.how-steps')).toContain('tag real keepers: later strings skip tagged Pokémon');
    expect(said('.review')).toContain('To keep one, favorite it first');
    expect(said('.stays')).toContain('Not protected unless you favorite or tag them');
  });
  it('is a favorite alone with Tagged off, unless "!#" is typed by hand', async () => {
    await guard('!#', false);
    expect(said('.how-steps')).toContain('favorite real keepers: later strings skip favorites');
    expect(said('.stays')).toContain('Not protected unless you favorite them');
    type($<HTMLInputElement>('#o-extra'), '!#'); await settle();
    expect(said('.how-steps')).toContain('later strings skip tagged Pokémon');
    type($<HTMLInputElement>('#o-extra'), ''); await settle();
  });
  it('needs one of them turned on when both are off', async () => {
    await guard('!favorite', false);
    expect(said('.how-steps')).toContain('turn on Favorited or Tagged under What to keep');
    expect(said('.review')).toContain('To keep one, turn on Favorited under What to keep and favorite it');
    expect(said('.stays')).toContain('Not protected unless you turn it on');
  });
});

it('says nothing of tag names when no tag can break these strings', async () => {
  expect(said('.tags-avoid')).toContain('Tag names to avoid');
  for (const [term] of GUARD_LABELS) if ($<HTMLInputElement>(`[data-guard="${term}"]`).checked) tick($<HTMLInputElement>(`[data-guard="${term}"]`), false);
  await settle();
  expect(document.querySelector('.tags-avoid')).toBeNull();
  expect(said('#result')).not.toContain('Tag names to avoid');
  expect(document.querySelector('[data-xcopy="4"]')).toBeNull();
});

it("marks the player's own terms as text a translator must leave alone, on buttons too", async () => {
  type($<HTMLInputElement>('#o-extra'), '!shiny,!lucky'); await settle();
  expect($('[data-only-out] [translate="no"]').textContent).toBe('!shiny&!lucky');
  expect($('#starts [translate="no"]').textContent).toBe('!shiny,!lucky');
});
