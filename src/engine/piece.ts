/** One string to paste. core: the same without the player's own terms, where there are any. */
export interface Piece { text: string; core?: string; note: string }
/** The part of a string IV Sieve answers for. */
export const coreOf = (p: Piece) => p.core ?? p.text;
