import { describe, expect, it } from 'vitest';
import { scaleOf } from './scale-of';

describe('scaleOf', () => {
  it('reads the scale of a computed matrix', () => {
    expect(scaleOf('matrix(1.04, 0, 0, 1.04, 0, 0)')).toBe(1.04);
  });

  it.each(['none', 'matrix(0, 0, 0, 0, 0, 0)', 'matrix(x, 0, 0, 1, 0, 0)'])(
    'is 1 for %s',
    (transform) => {
      expect(scaleOf(transform)).toBe(1);
    },
  );
});
