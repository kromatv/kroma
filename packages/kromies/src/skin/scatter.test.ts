import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { numbers } from './numbers';
import { scatter } from './scatter';

const EVERYWHERE = () => 1;

const ON_THE_LARGE = (corner: number) => (corner < 3 ? 0 : 1);

/** A small face on the left, and one nine times as large on the right. */
function twoFaces() {
  const corners = [0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 0, 3, 0];
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
}

describe('scatter', () => {
  it('puts nine times as many points on a face nine times as large', () => {
    const spots = scatter(twoFaces(), 1000, { next: numbers(7), wantedAt: EVERYWHERE });

    const onTheSmall = spots.filter(({ corners }) => corners[0] === 0);

    expect(onTheSmall).toHaveLength(100);
  });

  it('puts none where they are not wanted', () => {
    const spots = scatter(twoFaces(), 50, { next: numbers(7), wantedAt: ON_THE_LARGE });

    expect(new Set(spots.map(({ corners }) => corners[0]))).toEqual(new Set([3]));
  });

  it('keeps every point inside its face', () => {
    const spots = scatter(twoFaces(), 200, { next: numbers(7), wantedAt: EVERYWHERE });

    const sums = spots.map(({ shares }) => shares.reduce((sum, share) => sum + share, 0));

    expect(Math.min(...spots.flatMap(({ shares }) => shares))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...sums)).toBeCloseTo(1);
    expect(Math.min(...sums)).toBeCloseTo(1);
  });

  it('follows the index of a body whose faces share corners', () => {
    const body = twoFaces().setIndex([3, 4, 5]);

    const [spot] = scatter(body, 1, { next: numbers(7), wantedAt: EVERYWHERE });

    expect(spot?.corners).toEqual([3, 4, 5]);
  });

  it('answers the first corner for a body without a face', () => {
    const [spot] = scatter(new BufferGeometry(), 1, { next: numbers(7), wantedAt: EVERYWHERE });

    expect(spot?.corners).toEqual([0, 0, 0]);
  });
});
