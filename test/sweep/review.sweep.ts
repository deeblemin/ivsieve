import { expect, it } from 'vitest';
import { review } from './sweep';

it('finds nothing new in the species data that needs a look', () => { expect(review()).toEqual([]); });
