/**
 * Whether an object itself has this key. Every object also answers to "constructor" and the like, so a word that was typed, or came
 * from a link or saved settings, is never looked up with `obj[word]` or `word in obj` alone. (Object.hasOwn is too new for some phones.)
 */
export const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
