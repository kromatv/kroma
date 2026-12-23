import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placeOf } from './seats';

const at = (place: Parameters<typeof placeOf>[0]) => new Vector3(...placeOf(place));

describe('placeOf', () => {
  it('puts the seat at the window beside the one at the aisle, and the next row behind', () => {
    const [aisle, window, behind] = [
      at({ row: 0, seat: 0 }),
      at({ row: 0, seat: 1 }),
      at({ row: 1, seat: 0 }),
    ];

    const [aside, back] = [window.clone().sub(aisle), behind.clone().sub(aisle)];

    expect(aside.length()).toBeCloseTo(0.83, 5);
    expect(back.length()).toBeCloseTo(1.16, 5);
    expect(aside.dot(back)).toBeCloseTo(0, 5);
    expect(behind.z).toBeLessThan(aisle.z);
  });

  it('moves towards the edge of the seat and up, or back against it with less than nothing', () => {
    const [seat, edge] = [at({ row: 2, seat: 1 }), at({ row: 2, seat: 1, ahead: 0.4, high: 0.6 })];

    expect(edge.z).toBeGreaterThan(seat.z);
    expect(edge.y).toBe(0.6);
    expect(edge.setY(0).distanceTo(seat)).toBeCloseTo(0.4, 5);
    expect(at({ row: 2, seat: 1, ahead: -0.06 }).z).toBeLessThan(seat.z);
  });
});
