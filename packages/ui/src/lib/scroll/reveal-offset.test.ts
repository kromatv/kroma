import { describe, expect, it } from 'vitest';
import { RING_ROOM } from '#ui/core/tokens';
import { type Resting, revealOffset } from './reveal-offset';

const page: Resting = { axis: 'y', mode: 'start', lead: 60, offsetFromStart: 120 };
const rail: Resting = { ...page, axis: 'x' };
const extent = { offset: 200, viewport: 1000, content: 5000 };

describe('revealOffset', () => {
  it('rests a row of a page at the offset below the top edge', () => {
    expect(revealOffset(page, { top: 900, size: 300 }, extent)).toBe(780);
  });

  it('shows the start of a page whole for the row its padding leads to', () => {
    expect(revealOffset(page, { top: 60, size: 300 }, extent)).toBe(0);
  });

  it('rests a tile of a rail past the room of its ring, the first one included', () => {
    expect(revealOffset(rail, { top: 900, size: 300 }, extent)).toBe(780 - RING_ROOM);
    expect(revealOffset({ ...rail, offsetFromStart: 0 }, { top: 60, size: 300 }, extent)).toBe(
      60 - RING_ROOM,
    );
  });

  it('moves a list by the row, its ring and the offset, and only when it has to', () => {
    const list: Resting = { ...page, mode: 'nearest' };

    expect(revealOffset(list, { top: 600, size: 300 }, extent)).toBe(200);
    expect(revealOffset(list, { top: 1200, size: 300 }, extent)).toBe(620 + RING_ROOM);
  });
});
