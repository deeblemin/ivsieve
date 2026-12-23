/**
 * A number with commas ("1,234"). Whole numbers are written by hand: the browser's own formatter takes a phone tens of
 * milliseconds to start up, in the middle of the first draw. Anything else goes to it.
 */
export const n = (x: number): string => (Number.isInteger(x) && Math.abs(x) < 1e15 ? String(x).replace(/\B(?=(\d{3})+$)/g, ',') : x.toLocaleString('en-US'));
