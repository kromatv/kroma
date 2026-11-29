import { describe, expect, it } from 'vitest';
import { railEdge } from './rail-scroller.component';

describe('a row a finger pans', () => {
  it('keeps no ring room at its ends, since nothing there lights a ring', () => {
    expect(railEdge({ scoped: false, gap: 10 })).toBe(0);
  });
});
