import { describe, expect, it } from 'vitest';
import { RING_ROOM } from '#ui/core/tokens';
import { railEdge, railPull } from './rail-scroller.component';

describe('the ring room at the ends of a row', () => {
  it('makes up what the half-gap around a tile leaves short of the ring', () => {
    expect(railEdge({ scoped: false, gap: 10 })).toBe(RING_ROOM - 5);
  });

  it('adds nothing when the half-gap already holds the ring', () => {
    expect(railEdge({ scoped: false, gap: RING_ROOM * 4 })).toBe(0);
  });

  it('adds nothing to a translated row, whose clip already reaches past it', () => {
    expect(railEdge({ scoped: true, gap: 10 })).toBe(0);
  });
});

describe('how far a row reaches past its box', () => {
  it('reaches out by the ring room before its first tile, so the art lines up', () => {
    expect(railPull({ scoped: false, gap: 10 })).toBe(RING_ROOM);
  });

  it('reaches out by the half-gap alone when that already holds the ring', () => {
    expect(railPull({ scoped: false, gap: RING_ROOM * 4 })).toBe(RING_ROOM * 2);
  });

  it('reaches out by the half-gap around a tile when translated', () => {
    expect(railPull({ scoped: true, gap: 10 })).toBe(5);
  });
});
