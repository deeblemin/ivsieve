/// <reference lib="webworker" />
/**
 * A background worker's first file. The page sends the species table as the first message ({ species }), so the worker
 * doesn't download its own copy; only then does the engine load. Messages that arrive meanwhile wait their turn here:
 * a worker that set its handler only after awaiting would lose them, and the page would wait forever.
 */
import type { Job, Task } from './worker';

type Init = { species: unknown[] };
const waiting: (Job | Task)[] = [];
let answer: ((m: Job | Task, post: (r: unknown) => void) => void) | null = null;
const post = (r: unknown) => (self as unknown as Worker).postMessage(r);

self.onmessage = (ev: MessageEvent<Init | Job | Task>) => {
  const m = ev.data;
  if (m && 'species' in m) { void start(m.species); return; }
  if (answer) answer(m, post); else waiting.push(m);
};

async function start(species: unknown[]) {
  (globalThis as { __ivsieveSpecies?: unknown[] }).__ivsieveSpecies = species;
  try {
    const engine = await import('./worker');
    answer = engine.answer;
    for (const m of waiting.splice(0)) answer(m, post);
  } catch (e) {
    // Throw where the page sees it: an uncaught error is the worker's error event, and the pool then computes in the page.
    setTimeout(() => { throw e; });
  }
}
