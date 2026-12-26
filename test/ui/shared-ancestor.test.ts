// @vitest-environment jsdom
/** Which earlier Pokémon the notes on other evolutions name, and that they count every card that shares it: a warning lost here is a keeper
 * transferred without a word. */
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeState, example, rule, type Rule } from '../../src/app/state';
import { $$, boot, reopen as again } from './setup';

/** A device with nothing saved: a setup kept from the last page would have a warning of its own. */
const reopen = (hash: string) => { localStorage.clear(); return again(hash); };
const link = (...cards: [string, Rule][]) => `#s=${encodeState({ ...example(), targets: cards.map(([species, r]) => ({ species, family: true, rules: [r] })) })}`;
const warnings = () => $$('#result .warn').map((p) => p.textContent!).filter((t) => /'s best for/.test(t)).map((t) => t.split(' If you')[0]);
const card = () => $$('.fam').map((p) => p.textContent!).join(' ');
beforeAll(() => boot(link(['hydrapple', rule('great')])), 60_000);

describe('the notes on other evolutions', () => {
  it('names the Pokémon that becomes them, not the one in between', async () => {
    expect(warnings()).toEqual(["Applin's best for Flapple or Appletun aren't protected."]);
    expect(card()).toContain('Applin can also become Flapple or Appletun.');
    expect(card()).not.toContain('Dipplin can also become');
    await reopen(link(['beautifly', rule('great')]));
    expect(warnings()).toEqual(["Wurmple's best for Dustox or Cascoon aren't protected."]);
  });
  it('keeps regional forms apart', async () => {
    await reopen(link(['slowking_galarian', rule('great')], ['slowbro', { ...rule('great'), topAtkMin: '115' }]));
    expect(warnings()).toEqual(["Slowpoke (Galarian)'s best for Slowbro (Galarian) isn't protected.", "Slowpoke's best for Slowking isn't protected."]);
  });
  it("counts every card's leagues, whatever their order", async () => {
    const cards: [string, Rule][] = [['beautifly', rule('master')], ['silcoon', rule('great')]];
    for (const xs of [cards, [...cards].reverse()]) {
      await reopen(link(...xs));
      expect(warnings()).toEqual([expect.stringMatching(/^Wurmple's best for (Dustox or Cascoon|Cascoon or Dustox) aren't protected\.$/)]);
      expect($$('#result .same-best')).toEqual([]);
    }
    await reopen(link(['appletun', rule('great')], ['dipplin', rule('great')]));
    expect(warnings()).toEqual(["Applin's best for Hydrapple or Flapple aren't protected."]);
  });
});
