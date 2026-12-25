import { expect, it } from 'vitest';
import { sweep } from './sweep';

it('builds safe strings for every setup in shard 2 of 4', () => { expect(sweep(2, 4)).toEqual({ missing: [], unsafe: [] }); }, 30 * 60_000);
