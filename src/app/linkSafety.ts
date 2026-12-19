/**
 * A link carries the sharer's whole setup, including settings that describe the sharer rather than whoever opens
 * it: their device's paste limit, whether their catches were powered up, the protections they chose to switch off.
 * Opened by someone else (it matches none of their saved setups), the first two go back to the safe default, and
 * the page lists what changed and which protections the link switches off (the owner chose to carry those over). Pure, so it is unit tested.
 */
import { langName } from './i18n';
import { ANDROID_SAFE, GUARD_LABELS, example, type State } from './state';

/** Whether protections a link switched off are switched back on (the owner chose this; false only lists them). */
export const RESET_PROTECTIONS = false;

const KEEPS: [key: 'keepHundo' | 'keepFunctional' | 'keepNundo', label: string][] = [
  ['keepHundo', 'Hundos'], ['keepFunctional', 'Functional hundos'], ['keepNundo', 'Nundos'],
];
const n = (x: number) => x.toLocaleString('en-US');
/** "A", "A and B", "A, B and C". */
export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export interface Adjusted { state: State; changed: string[]; carried: string[] }

/** The settings from a link, made safe for a player they may not describe, with plain sentences about what changed. */
export function adjustForNewcomer(input: State, resetProtections = RESET_PROTECTIONS): Adjusted {
  const st: State = JSON.parse(JSON.stringify(input));
  const changed: string[] = [];
  const carried: string[] = [];
  if (st.fresh) {
    st.fresh = false;
    changed.push('"Never powered up" is off. Turn it on only if it is true of your own catches.');
  }
  if (st.maxLen > ANDROID_SAFE) {
    changed.push(`Characters per paste is ${n(ANDROID_SAFE)} (the link had ${n(st.maxLen)}). Raise it only after the paste test passes on your device.`);
    st.maxLen = ANDROID_SAFE;
  }
  const off = [
    ...GUARD_LABELS.filter(([t]) => st.guardsOff.includes(t)).map(([, label]) => label.replace(/ \(.*\)$/, '')),
    ...KEEPS.filter(([k]) => !st[k]).map(([, label]) => label),
  ];
  if (off.length) {
    if (resetProtections) {
      const def = example();
      st.guardsOff = def.guardsOff;
      for (const [k] of KEEPS) st[k] = def[k];
      changed.push(`Protection is back on for ${list(off)}. The link had switched it off: change it under Options if you mean to.`);
    } else carried.push(`This link turns off protection for ${list(off)}. Turn it back on under Options unless you mean to transfer them.`);
  }
  if (Object.keys(st.words).length) {
    st.words = {};
    changed.push('The link\'s own corrections to game words aren\'t used: they were checked in the sharer\'s game, not yours. Add your own under Options if a word is wrong.');
  }
  if (st.lang !== 'english') carried.push(`Strings are in ${langName(st.lang)}, and need confirming on this device under Options.`);
  return { state: st, changed, carried };
}
