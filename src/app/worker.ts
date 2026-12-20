/// <reference lib="webworker" />
import { attempt, optimize, type OptimizeInput, type Outcome } from './optimize';

/** compareOnly: just the comparison at compareLen (run beside the main job, so the strings don't wait for it). */
export interface Job { id: number; input: OptimizeInput; compareLen?: number; compareOnly?: boolean }
export interface JobResult { id: number; outcome: Outcome | null; compare?: Outcome | null; error?: string }

export function run(job: Job): JobResult {
  try {
    if (job.compareOnly) {
      const c = attempt({ ...job.input, maxLen: job.compareLen! }, { useStars: true, perDex: job.input.entries.some((e) => e.scope.length > 1) });
      return { id: job.id, outcome: null, compare: c.check.ok ? c : null };
    }
    const outcome = optimize(job.input);
    let compare: Outcome | null | undefined;
    if (job.compareLen && outcome?.check.ok) {
      const c = attempt({ ...job.input, maxLen: job.compareLen }, { useStars: true, perDex: job.input.entries.some((e) => e.scope.length > 1) });
      compare = c.check.ok ? c : null;
    }
    return { id: job.id, outcome, compare };
  } catch (e) {
    return { id: job.id, outcome: null, error: String(e) };
  }
}

declare const WorkerGlobalScope: { new (): unknown } | undefined;
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (ev: MessageEvent<Job>) => (self as unknown as Worker).postMessage(run(ev.data));
}
