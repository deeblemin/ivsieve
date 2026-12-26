/* The strings being built and the ones on screen: what they are for, and whether they still match the settings. */
import { checkHere, onlyThese, readWords, underCap } from './device';
import { badWords } from './gameLang';
import type { OptimizeInput } from './optimize';
import { daysBad, extraBad, maxBad } from './options';
import type { Reason } from './plan';
import { state } from './session';
import type { Outcome } from './strategy';
import type { JobResult } from './worker';

/** Everything the strings depend on. Copying compares it with the strings on screen, so a copy can never hand out strings for older settings, whichever way the settings changed. */
export const inputKey = () => JSON.stringify([state, readWords(), checkHere(), daysBad, maxBad, extraBad, [...badWords], [...underCap.read()], [...onlyThese.read()]]);

/* ---------- being built ---------- */
/** Counts the builds: only the last one asked for is shown. */
export let jobId = 0;
export const newJob = () => ++jobId;
export let jobKey = ''; // the settings the strings being built are for
export let lastInput: { input: OptimizeInput; total: number; warnings: string[]; breakdown: Reason[] } | null = null;
export const compares = new Map<number, Outcome | null>();

/* ---------- on screen ---------- */
/** The result on screen, to draw it again when something else it shows changes (a copied mark, the comparison). */
export let shown: JobResult | null = null;
let shownKey = ''; // the settings the strings on screen are for ('' while none are)
/** Whether the strings on screen match the current settings. */
export const upToDate = () => shownKey !== '' && shownKey === inputKey();
export let shownPieces: string[] = []; // as copied: in the game's language
export let modelPieces: string[] = []; // in English, as the IV checker reads them: with those of the player's own terms that go by IVs, CP and HP
export let shownUserTerms: string[] = [];
export let extraCopies: string[] = [];
/** What each paste sorts, for the message once it is copied: two setups' strings can end the same. */
export let shownNames: string[] = [];
/** The share left to check for each species, by its name, for the strings on screen. */
export let shownEach: Record<string, number | null> = {};
/** Copy was refused until it is answered: brought into view with the new strings. */
export let askAtCopy = false;
/** The settings (as in jobKey) whose Copy was refused, so the question keeps saying so however often it is drawn again; '' once copied. */
export let refusedFor = '';
/** The paste whose Copy waits for an answer about the player's tags (see tagNamesHtml), or null. */
export let tagAsk: number | null = null;

export function setLastInput(v: typeof lastInput) { lastInput = v; }
export function setShownPieces(v: typeof shownPieces) { shownPieces = v; }
export function setModelPieces(v: typeof modelPieces) { modelPieces = v; }
export function setExtraCopies(v: typeof extraCopies) { extraCopies = v; }
export function setShownKey(v: typeof shownKey) { shownKey = v; }
export function setJobKey(v: typeof jobKey) { jobKey = v; }
export function setShown(v: typeof shown) { shown = v; }
export function setShownNames(v: typeof shownNames) { shownNames = v; }
export function setShownEach(v: typeof shownEach) { shownEach = v; }
export function setShownUserTerms(v: typeof shownUserTerms) { shownUserTerms = v; }
export function setAskAtCopy(v: typeof askAtCopy) { askAtCopy = v; }
export function setRefusedFor(v: typeof refusedFor) { refusedFor = v; }
export function setTagAsk(v: typeof tagAsk) { tagAsk = v; }
