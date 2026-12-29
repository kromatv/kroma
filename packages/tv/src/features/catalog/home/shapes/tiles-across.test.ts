import { RAIL_GAP } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { PAGE_ROOM, postersAcross, tilesAcross } from './tiles-across';

describe('tiles across a row', () => {
  it('fill the room, the gaps between them included', () => {
    const { pitch, width } = tilesAcross(PAGE_ROOM, 4);

    expect(pitch - width).toBe(RAIL_GAP);
    expect(width * 4 + RAIL_GAP * 3).toBe(PAGE_ROOM);
  });

  it('are half as tall again as they are wide for posters', () => {
    expect(postersAcross(984, 5)).toEqual({ pitch: 200, width: 184, height: 276 });
  });
});
