/* Which cards and spreads are open on screen, and what names them there. None of it is saved. */
import { state } from './session';
import type { Rule, Target } from './state';

/** Cards the player opened or closed. Not saved: with 2 or more cards, each starts closed, as a one-line summary. */
export const cardOpen = new WeakMap<Target, boolean>();
/** A lone card, or one with no species yet, is always open. An exception in a setup for all species starts closed even alone. */
export const isOpen = (t: Target) => (state.targets.length < 2 && !state.all) || !t.species || (cardOpen.get(t) ?? false);
/** Keep every card as it shows now, before a change to the list that would apply the defaults again. */
export const pinCards = () => state.targets.forEach((t) => cardOpen.set(t, isOpen(t)));
/** Spreads whose "More options" the player opened (or that opened for a field that can't be read). */
export const moreOpen = new WeakSet<Rule>();
/** A name for a card or spread that stays with it when others are added or removed before it (see paint). */
const keys = new WeakMap<object, number>();
let lastKey = 0;
export const keyOf = (x: object) => { let k = keys.get(x); if (!k) keys.set(x, k = ++lastKey); return k; };
