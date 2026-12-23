import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { tileOf } from './tile';

describe('tileOf', () => {
  it('is as wide as asked, round its own middle', () => {
    const tile = tileOf(0.2);
    tile.computeBoundingBox();

    const size = tile.boundingBox?.getSize(new Vector3());
    const middle = tile.boundingBox?.getCenter(new Vector3());

    expect(size?.x).toBeCloseTo(0.2, 3);
    expect(size?.y).toBeCloseTo(0.2, 3);
    expect(size?.z).toBeCloseTo(0.045, 5);
    expect(middle?.length()).toBeCloseTo(0, 5);
  });

  it('shows its picture the right way round on both faces', () => {
    const tile = tileOf(0.2);
    const [position, normal, uv] = ['position', 'normal', 'uv'].map((name) =>
      tile.getAttribute(name),
    );
    const corners = Array.from({ length: position?.count ?? 0 }, (_, index) => ({
      x: position?.getX(index) ?? 0,
      faces: normal?.getZ(index) ?? 0,
      u: uv?.getX(index) ?? 0,
    }));

    const [front, back] = [1, -1].map((side) =>
      corners.filter(({ x, faces }) => x > 0.05 && faces * side > 0.9).map(({ u }) => u),
    );

    expect(Math.min(...(front ?? []))).toBeGreaterThan(0.7);
    expect(Math.max(...(back ?? []))).toBeLessThan(0.3);
  });
});
