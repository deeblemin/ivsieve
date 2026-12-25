import { expect, it } from 'vitest';
import { sweep } from './sweep';

it('builds safe strings for every setup in shard 3 of 4', () => { expect(sweep(3, 4)).toEqual({ missing: [], unsafe: [] }); }, 30 * 60_000);
