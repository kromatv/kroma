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

  it('has a round edge that turns from the face to the side with no corner in it', () => {
    const tile = tileOf(0.2);
    const [position, normal] = [tile.getAttribute('position'), tile.getAttribute('normal')];

    const turns = Array.from({ length: position.count }, (_, index) => ({
      deep: Math.abs(position.getZ(index)),
      facing: Math.abs(normal.getZ(index)),
      outward:
        position.getX(index) * normal.getX(index) + position.getY(index) * normal.getY(index),
      long: Math.hypot(normal.getX(index), normal.getY(index), normal.getZ(index)),
    }));

    const [face, side] = [
      turns.filter(({ deep }) => deep > 0.0224),
      turns.filter(({ deep }) => deep < 0.0096),
    ];
    expect(Math.min(...face.map(({ facing }) => facing))).toBeCloseTo(1, 3);
    expect(Math.max(...side.map(({ facing }) => facing))).toBeCloseTo(0, 3);
    expect(Math.min(...side.map(({ outward }) => outward))).toBeGreaterThan(0.09);
    expect(turns.every(({ long }) => Math.abs(long - 1) < 1e-5)).toBe(true);
  });
});
