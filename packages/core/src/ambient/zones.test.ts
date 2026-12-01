import { describe, expect, it } from 'vitest';
import { edgeZones } from './zones';

describe('edgeZones', () => {
  it('lays the top and bottom left to right, then the sides top to bottom', () => {
    const zones = edgeZones({ across: 2, down: 1, depth: 0.2 });

    expect(zones).toEqual([
      { edge: 'top', rect: { x: 0, y: 0, w: 0.5, h: 0.2 } },
      { edge: 'top', rect: { x: 0.5, y: 0, w: 0.5, h: 0.2 } },
      { edge: 'bottom', rect: { x: 0, y: 0.8, w: 0.5, h: 0.2 } },
      { edge: 'bottom', rect: { x: 0.5, y: 0.8, w: 0.5, h: 0.2 } },
      { edge: 'left', rect: { x: 0, y: 0, w: 0.2, h: 1 } },
      { edge: 'right', rect: { x: 0.8, y: 0, w: 0.2, h: 1 } },
    ]);
  });
});
