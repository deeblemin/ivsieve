/** Several tabs on one saved list: whatever order their saves and the news of them arrive in, they must agree and settle. */
import { describe, expect, it } from 'vitest';
import { canonical, fresh, parseStore, reconcile, serialize, updateSetup, type Store } from '../../src/app/setups';
import { example, type State } from '../../src/app/state';

/** Browser tabs as the page runs them: a save reads the list, changes the open setup and writes; others hear of it later. */
function world(tabs: number, seed: number) {
  let x = seed;
  const rnd = (n: number) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
  let disk = serialize(fresh(example()));
  const read = () => parseStore(disk, null).store!;
  const id = read().current;
  const news: number[] = []; // tabs that have a storage event waiting
  let writes = 0;
  const all = Array.from({ length: tabs }, () => ({ state: example(), key: canonical(example()), rev: 0, saved: canonical(example()) }));
  const write = (t: number, list: Store) => { disk = serialize(list); writes++; all.forEach((_, k) => { if (k !== t) news.push(k); }); };
  const see = (t: number) => { const s = read().setups[0]; all[t].key = canonical(s.state); all[t].rev = Math.max(all[t].rev, s.rev ?? 0); };
  const save = (t: number, from = read()) => { write(t, updateSetup(from, id, all[t].state, all[t].rev)); all[t].saved = canonical(all[t].state); see(t); };
  const hear = (t: number) => {
    const s = read().setups[0], me = all[t];
    const step = reconcile(s, { key: me.key, rev: me.rev, unsaved: canonical(me.state) !== me.saved });
    if (step === 'rewrite') save(t);
    if (step === 'follow') { me.state = s.state; me.saved = canonical(s.state); }
    if (step !== 'keep') see(t);
    return step;
  };
  /** Deliver everything waiting, in any order. */
  const calm = () => { let n = 0; while (news.length) { if (++n > 500) throw new Error('the tabs never settle'); hear(news.splice(rnd(news.length), 1)[0]); } };
  return { rnd, read, all, save, hear, calm, news, write, id, writes: () => writes };
}
const off = (st: State, on: boolean): State => ({ ...st, guardsOff: on ? [] : ['!shiny'] });

describe('tabs sharing a setup', () => {
  it('a protection turned back on in the other tab stays on', () => {
    const w = world(2, 1);
    w.all[0].state = off(w.all[0].state, false); w.save(0); w.calm();
    expect(w.all[1].state.guardsOff).toEqual(['!shiny']);
    w.all[1].state = off(w.all[1].state, true); w.save(1);
    const before = w.writes();
    w.calm();
    expect(w.all.map((t) => t.state.guardsOff)).toEqual([[], []]);
    expect(w.read().setups[0].state.guardsOff).toEqual([]);
    expect(w.writes()).toBe(before); // following never writes
  });
  it('a change lost because another tab saved the list from before it is saved again', () => {
    const w = world(2, 1);
    const old = w.read();
    w.all[0].state = off(w.all[0].state, false); w.save(0);
    w.write(1, old); // the other tab had read the list just before
    expect(w.hear(0)).toBe('rewrite');
    w.calm();
    expect(w.read().setups[0].state.guardsOff).toEqual(['!shiny']);
  });
  it('a change saved by an older release (which keeps no count) is followed', () => {
    const w = world(2, 1);
    w.all[0].state = off(w.all[0].state, false); w.save(0);
    const { rev: _, ...s } = w.read().setups[0];
    w.write(1, { ...w.read(), setups: [{ ...s, state: off(s.state, true) }] });
    expect(w.hear(0)).toBe('follow');
  });
  it('agrees and settles after any mix of changes, reverts, overlapping saves and late news', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const w = world(2 + (seed % 3), seed);
      let old = w.read();
      for (let i = 0; i < 25; i++) {
        const t = w.rnd(w.all.length), me = w.all[t];
        const what = w.rnd(6);
        if (what < 2) { me.state = off(me.state, w.rnd(2) === 0); w.save(t); }
        else if (what === 2) { me.state = { ...me.state, catchDays: w.rnd(3) }; w.save(t); }
        else if (what === 3) old = w.read();
        else if (what === 4) { w.write(t, old); w.news.push(t); } // saved from a list read earlier
        else if (w.news.length) w.hear(w.news.shift()!);
      }
      w.calm();
      const saved = canonical(w.read().setups[0].state);
      expect(w.all.map((t) => canonical(t.state)), `seed ${seed}`).toEqual(w.all.map(() => saved));
    }
  });
});
