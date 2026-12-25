/* The background workers, and the steps of optimize() shared among them. */
import { configsFor, outcomeOf, pickNext, type Candidate } from './strategy';
import type { Job, JobResult, Task, TaskResult } from './worker';
import type { Verification } from '../engine';

interface Queued { task: Task; gen: number; done: (r: TaskResult) => void }

/**
 * A few background workers sharing a queue of tasks. Each new job starts a new generation: queued tasks
 * of older ones are dropped, and answers to them are ignored. If a worker fails, the pool stops for good
 * and onBroken runs, so the page can compute on its own instead.
 */
export class Pool {
  private slots: { w: Worker; job: Queued | null }[] = [];
  private queue: Queued[] = [];
  private gen = 0;
  broken = false;
  onBroken: () => void = () => {};

  constructor(make: () => Worker, size: number) {
    for (let i = 0; i < size; i++) {
      const slot = { w: make(), job: null as Queued | null };
      slot.w.addEventListener('message', (ev: MessageEvent<TaskResult>) => {
        const q = slot.job;
        slot.job = null;
        if (q && q.gen === this.gen && !this.broken) q.done(ev.data); // first, so a keeper check it queues goes next
        this.pump();
      });
      slot.w.addEventListener('error', (e) => { e.preventDefault(); this.fail(); });
      this.slots.push(slot);
    }
  }

  private pump() {
    for (const s of this.slots) {
      if (s.job || !this.queue.length || this.broken) continue;
      s.job = this.queue.shift()!;
      s.w.postMessage(s.job.task);
    }
  }

  private fail() {
    if (this.broken) return;
    this.broken = true;
    this.queue = [];
    for (const s of this.slots) s.w.terminate();
    this.onBroken();
  }

  /** Starts a new generation and drops queued tasks of older ones. */
  next(): number {
    this.queue = [];
    return ++this.gen;
  }

  /** Queues a task of this generation; urgent ones go to the front of the queue. */
  add(gen: number, task: Task, done: (r: TaskResult) => void, urgent = false) {
    if (gen !== this.gen || this.broken) return;
    const q = { task, gen, done };
    if (urgent) this.queue.unshift(q); else this.queue.push(q);
    this.pump();
  }
}

/**
 * Runs one job on the pool: every strategy at once, then the keeper check of the best candidate (the next best
 * only if it fails), picked by the same steps as optimize(). The strings go to done; the comparison at another
 * length, if asked for, goes to compared and never holds the strings up. step: a strategy is done, so the workers are running.
 */
export function solve(pool: Pool, job: Job, done: (r: JobResult) => void, compared: (r: JobResult) => void, step: () => void = () => {}) {
  const gen = pool.next();
  const { input } = job;
  const configs = configsFor(input.entries, input.prefer);
  const cands: Candidate[] = [];
  const failed = new Map<number, Verification>();
  let built = 0, over = false;
  const stop = (r: JobResult) => { if (!over) { over = true; done(r); } };
  const checkNext = () => {
    const i = pickNext(cands, new Set(failed.keys()), input.prefer);
    if (i < 0) return stop({ id: job.id, outcome: cands.length ? outcomeOf(cands[0], failed.get(0)!, 1) : null });
    pool.add(gen, { kind: 'check', input, cand: cands[i] }, (r) => {
      if (r.error || !r.check) return stop({ id: job.id, outcome: null, error: r.error });
      if (r.check.ok) return stop({ id: job.id, outcome: outcomeOf(cands[i], r.check, configs.length, cands) });
      failed.set(i, r.check);
      checkNext();
    }, true);
  };
  if (!configs.length) stop({ id: job.id, outcome: null });
  configs.forEach((config, i) => pool.add(gen, { kind: 'cand', input, config }, (r) => {
    step();
    if (r.error || !r.cand) return stop({ id: job.id, outcome: null, error: r.error });
    cands[i] = r.cand;
    if (++built === configs.length) checkNext();
  }));
  if (job.compareLen) pool.add(gen, { kind: 'compare', input, compareLen: job.compareLen }, (r) => compared({ id: job.id, outcome: null, compare: r.compare ?? null }));
}
