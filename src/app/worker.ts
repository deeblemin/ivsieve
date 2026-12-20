/// <reference lib="webworker" />
import { attempt, candidate, checkCandidate, optimize, type Candidate, type Config, type OptimizeInput, type Outcome } from './optimize';
import type { Verification } from '../engine';

/** A whole job, computed in one go: the page's fallback when it can't use background workers. */
export interface Job { id: number; input: OptimizeInput; compareLen?: number }
export interface JobResult { id: number; outcome: Outcome | null; compare?: Outcome | null; error?: string }

/** One step of a job, for the worker pool: build a strategy, check a candidate, or compare at another length. */
export type Task =
  | { kind: 'cand'; input: OptimizeInput; config: Config }
  | { kind: 'check'; input: OptimizeInput; cand: Candidate }
  | { kind: 'compare'; input: OptimizeInput; compareLen: number };
export interface TaskResult { cand?: Candidate; check?: Verification; compare?: Outcome | null; error?: string }

const compareAt = (input: OptimizeInput, maxLen: number): Outcome | null => {
  const c = attempt({ ...input, maxLen }, { useStars: true, perDex: input.entries.some((e) => e.scope.length > 1) });
  return c.check.ok ? c : null;
};

export function run(job: Job): JobResult {
  try {
    const outcome = optimize(job.input);
    const compare = job.compareLen && outcome?.check.ok ? compareAt(job.input, job.compareLen) : undefined;
    return { id: job.id, outcome, compare };
  } catch (e) {
    return { id: job.id, outcome: null, error: String(e) };
  }
}

export function runTask(t: Task): TaskResult {
  try {
    if (t.kind === 'cand') return { cand: candidate(t.input, t.config) };
    if (t.kind === 'check') return { check: checkCandidate(t.input, t.cand) };
    return { compare: compareAt(t.input, t.compareLen) };
  } catch (e) {
    return { error: String(e) };
  }
}

/** A message to a worker is a whole job or one task of the pool. */
export const handle = (m: Job | Task): JobResult | TaskResult => ('kind' in m ? runTask(m) : run(m));

declare const WorkerGlobalScope: { new (): unknown } | undefined;
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (ev: MessageEvent<Job | Task>) => (self as unknown as Worker).postMessage(handle(ev.data));
}
