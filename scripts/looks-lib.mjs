// What scripts/looks.mjs reads from commit messages and package-lock.json.

/**
 * The pictures these commit messages say are meant to look different: a line "Looks-different: first-visit, all-open", with
 * the names of scenes in e2e-looks/looks.spec.ts, or "all". Each name once, in order.
 */
export const meantIn = (messages) => [...new Set([...messages.matchAll(/^Looks-different:(.*)$/gim)].flatMap((m) => m[1].split(',')).map((n) => n.trim().toLowerCase()).filter(Boolean))];

/** The version of Playwright in a package-lock.json, which decides the version of each browser. */
export const playwrightIn = (lock) => JSON.parse(lock).packages['node_modules/@playwright/test'].version;
