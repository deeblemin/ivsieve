/** A background worker's first file, with the page's side of it made up: what it is asked before its engine is there waits its turn. */
import { expect, it, vi } from 'vitest';
import type { AllTask } from '../../src/app/all/job';

it('answers, in order, what came before its engine loaded, and what comes after', async () => {
  const said: { kept?: Uint8Array[]; error?: string }[] = [];
  const self = { postMessage: (r: object) => { said.push(r); }, onmessage: null as ((e: { data: unknown }) => void) | null };
  vi.stubGlobal('self', self);
  try {
    await import('../../src/app/workerEntry');
    const { SPECIES } = await import('../../src/data');
    const ask = (many: number) => self.onmessage!({ data: { kind: 'keep', asked: Array.from({ length: many }, () => ({ bases: [], spreads: [] })) } satisfies AllTask });
    ask(1);
    self.onmessage!({ data: { species: SPECIES } });
    ask(2);
    expect(said).toEqual([]); // the engine is still loading
    await vi.waitFor(() => expect(said).toHaveLength(2), 20_000);
    ask(3);
    await vi.waitFor(() => expect(said).toHaveLength(3), 20_000);
    expect(said.map((x) => x.kept?.length)).toEqual([1, 2, 3]);
  } finally { vi.unstubAllGlobals(); }
});
