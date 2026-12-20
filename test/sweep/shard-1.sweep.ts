import { expect, it } from 'vitest';
import { sweep } from './sweep';

it('builds strings for every setup in shard 1 of 4', () => { expect(sweep(1, 4)).toEqual([]); }, 30 * 60_000);
