import { gradient } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { rampTo } from './ramp';

describe('a background going from one color to the next', () => {
  it('ends at the side it is sent to, through every color in turn', () => {
    expect(rampTo('bottom', ['#000', '#111 70%', '#222'])).toEqual(
      gradient('linear-gradient(to bottom, #000, #111 70%, #222)'),
    );
    expect(rampTo('right', ['#000', '#222'])).toEqual(
      gradient('linear-gradient(to right, #000, #222)'),
    );
  });
});
