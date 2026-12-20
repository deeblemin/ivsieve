import { expect, it } from 'vitest';
import { sweep } from './sweep';

it('builds strings for every setup in shard 0 of 4', () => { expect(sweep(0, 4)).toEqual([]); }, 30 * 60_000);
