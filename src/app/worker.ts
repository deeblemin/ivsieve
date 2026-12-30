/// <reference lib="webworker" />
import { attempt, candidate, checkCandidate, optimize, type Candidate, type Config, type OptimizeInput, type Outcome } from './optimize';
import type { Verification } from '../engine';
import type { AllResult, AllTask } from './all/job';
import type { AllOutcome } from './all/solve';

/** A whole job, computed in one go: the page's fallback when it can't use background workers. */
export interface Job { id: number; input: OptimizeInput; compareLen?: number }
export interface JobResult { id: number; outcome: Outcome | null; compare?: Outcome | null; error?: string; /** For a setup for all species, in place of the outcome. */ all?: AllOutcome }

/** One step of a job, for the worker pool: build a strategy, check a candidate, or compare at another length. */
export type Task =
  | { kind: 'cand'; input: OptimizeInput; config: Config }
  | { kind: 'check'; input: OptimizeInput; cand: Candidate }
  | { kind: 'compare'; input: OptimizeInput; compareLen: number }
  | AllTask;
export interface TaskResult extends AllResult { cand?: Candidate; check?: Verification; compare?: Outcome | null; error?: string }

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

export function runTask(t: Exclude<Task, AllTask>): TaskResult {
  try {
    if (t.kind === 'cand') return { cand: candidate(t.input, t.config) };
    if (t.kind === 'check') return { check: checkCandidate(t.input, t.cand) };
    return { compare: compareAt(t.input, t.compareLen) };
  } catch (e) {
    return { error: String(e) };
  }
}

const FOR_ALL: readonly string[] = ['keep', 'many', 'sure'] satisfies AllTask['kind'][];
const forAll = (m: Job | Task): m is AllTask => 'kind' in m && FOR_ALL.includes(m.kind);
/** A message to a worker is a whole job or one task of the pool. The part for all species loads with its first task. */
export const handle = (m: Job | Task): JobResult | TaskResult | Promise<TaskResult> =>
  (forAll(m) ? import('./all/job').then(({ runAll }) => runAll(m)).catch((e): TaskResult => ({ error: String(e) })) : 'kind' in m ? runTask(m) : run(m));
/** Answers a message, at once or as soon as its answer is there. */
export function answer(m: Job | Task, post: (r: unknown) => void) { const r = handle(m); if (r instanceof Promise) void r.then(post); else post(r); }

declare const WorkerGlobalScope: { new (): unknown } | undefined;
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (ev: MessageEvent<Job | Task>) => answer(ev.data, (r) => (self as unknown as Worker).postMessage(r));
}
