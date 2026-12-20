import { describe, expect, it } from 'vitest';
import { Pool, solve } from '../../src/app/pool';
import { handle, type JobResult, type Task } from '../../src/app/worker';
import { optimize, type OptimizeInput } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, guardsFor, rule, type State } from '../../src/app/state';
import { prng } from '../helpers';

/** An in-process worker that answers after a random delay, so tasks finish out of order. */
function fakes(seed: number, opts: { breakOn?: Task['kind'] } = {}) {
  const { rand } = prng(seed);
  const log: Task[] = [];
  class W extends EventTarget {
    postMessage(t: Task) {
      log.push(t);
      setTimeout(() => {
        if (t.kind === opts.breakOn) this.dispatchEvent(Object.assign(new Event('error', { cancelable: true })));
        else this.dispatchEvent(new MessageEvent('message', { data: handle(t) }));
      }, Math.floor(rand() * 20));
    }
    terminate() {}
  }
  return { make: () => new W() as unknown as Worker, log };
}

const inputFor = (species: string[], prefer: 'pastes' | 'left' = 'pastes'): OptimizeInput => {
  const ex = example();
  const st: State = { ...ex, prefer, targets: species.map((s) => ({ species: s, family: true, rules: [rule('great')] })) };
  return { entries: plan(st).entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: 5000, prefer };
};
const solved = (pool: Pool, input: OptimizeInput, id = 1, compareLen?: number) => new Promise<{ r: JobResult; c?: JobResult }>((resolve) => {
  let r: JobResult | undefined, c: JobResult | undefined;
  solve(pool, { id, input, compareLen }, (x) => { r = x; if (!compareLen || c) resolve({ r, c }); }, (x) => { c = x; if (r) resolve({ r, c }); });
});

describe('worker pool', () => {
  it('picks exactly what optimize() picks, whatever order the strategies finish in', async () => {
    for (const [seed, species, prefer] of [[1, ['azumarill', 'medicham'], 'pastes'], [2, ['registeel', 'lanturn', 'swampert'], 'left']] as const) {
      const input = inputFor([...species], prefer);
      const { make, log } = fakes(seed);
      const { r, c } = await solved(new Pool(make, 3), input, 1, 20000);
      const want = optimize(input);
      expect(r.outcome?.config).toEqual(want?.config);
      expect(r.outcome?.result.pieces).toEqual(want?.result.pieces);
      expect(r.outcome?.check).toEqual(want?.check);
      expect(r.outcome?.tried).toBe(want?.tried);
      expect(c?.compare?.check.ok).toBe(true);
      expect(log.filter((t) => t.kind === 'check')).toHaveLength(1); // the best passed: nothing else needed checking
    }
  }, 120_000);
  it('drops the work of an older request', async () => {
    const { make, log } = fakes(3);
    const pool = new Pool(make, 1);
    let stale = false;
    solve(pool, { id: 1, input: inputFor(['medicham']) }, () => { stale = true; }, () => { stale = true; });
    const { r } = await solved(pool, inputFor(['azumarill']), 2);
    await new Promise((res) => setTimeout(res, 50));
    expect(stale).toBe(false);
    expect(r.id).toBe(2);
    expect(log.filter((t) => t.kind === 'cand' && t.input.entries[0].label.startsWith('Medicham'))).toHaveLength(1); // only the one already running
  }, 60_000);
  it('stops for good when a worker fails, so the page can compute on its own', async () => {
    const { make } = fakes(4, { breakOn: 'check' });
    const pool = new Pool(make, 2);
    const broken = new Promise<void>((res) => { pool.onBroken = res; });
    let answered = false;
    solve(pool, { id: 1, input: inputFor(['azumarill']) }, () => { answered = true; }, () => {});
    await broken;
    expect(pool.broken).toBe(true);
    expect(answered).toBe(false);
  }, 60_000);
});
