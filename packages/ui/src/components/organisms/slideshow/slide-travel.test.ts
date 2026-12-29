import { describe, expect, it } from 'vitest';
import { AWAY, driftTravel, fadedIn, pictureTravel, windowTravel } from './slide-travel';

const ROOM = { width: 400, soft: 288 };
const REST = 1.05;
const spare = (ROOM.width * (REST - 1)) / 2;

describe('how a slide comes over another', () => {
  it('waits past the end of the page, its soft edge out of sight', () => {
    expect(windowTravel(ROOM, 1) - ROOM.soft).toBe(ROOM.width);
    expect(windowTravel(ROOM, 0)).toBe(0);
  });

  it('leaves the slide on its way out under the one that comes', () => {
    expect(windowTravel(ROOM, -0.5)).toBe(0);
  });

  it('never shows the edge of the picture inside its soft edge', () => {
    const arriving = AWAY.filter((away) => away >= 0);

    for (const away of arriving) {
      const softEdge = Math.max(0, windowTravel(ROOM, away) - ROOM.soft);
      expect(pictureTravel(ROOM, away) - spare).toBeLessThanOrEqual(softEdge);
    }
  });

  it('never shows the end of the picture on its way out', () => {
    const leaving = AWAY.filter((away) => away < 0);

    for (const away of leaving) {
      const covered = Math.min(ROOM.width, windowTravel(ROOM, 1 + away));
      const end = ROOM.width + pictureTravel(ROOM, away) + spare;
      expect(end).toBeGreaterThanOrEqual(covered);
    }
  });

  it('takes the picture a third as far as the page', () => {
    expect(pictureTravel(ROOM, 1)).toBeCloseTo(ROOM.width * 0.35);
  });

  it('fades the slide that comes over the whole one that leaves', () => {
    expect([1, 0.25, 0, -0.5].map(fadedIn)).toEqual([0, 0.75, 1, 1]);
    expect(driftTravel(ROOM.width, 1)).toBe(16);
  });
});
