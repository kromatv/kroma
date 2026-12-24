import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { numbers } from './numbers';
import { type Spots, scatter } from './scatter';

const EVERYWHERE = () => 1;

const ON_THE_LARGE = (corner: number) => (corner < 3 ? 0 : 1);

/** A small face on the left, and one nine times as large on the right. */
function twoFaces() {
  const corners = [0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 0, 3, 0];
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
}

const facesOf = ({ corners }: Spots) => corners.filter((_, at) => at % 3 === 0);

describe('scatter', () => {
  it('puts nine times as many points on a face nine times as large', () => {
    const spots = scatter(twoFaces(), 1000, { next: numbers(7), wantedAt: EVERYWHERE });

    const onTheSmall = facesOf(spots).filter((corner) => corner === 0);

    expect(Math.abs(onTheSmall.length - 100)).toBeLessThanOrEqual(1);
  });

  it('spreads the first few as evenly as all of them', () => {
    const spots = scatter(twoFaces(), 1000, { next: numbers(7), wantedAt: EVERYWHERE });

    const few = facesOf(spots).subarray(0, 100);

    expect(Math.abs(few.filter((corner) => corner === 0).length - 10)).toBeLessThanOrEqual(1);
  });

  it('puts none where they are not wanted', () => {
    const spots = scatter(twoFaces(), 50, { next: numbers(7), wantedAt: ON_THE_LARGE });

    expect(new Set(facesOf(spots))).toEqual(new Set([3]));
  });

  it('keeps every point inside its face', () => {
    const { count, shares } = scatter(twoFaces(), 200, {
      next: numbers(7),
      wantedAt: EVERYWHERE,
    });

    const sums = Array.from({ length: count }, (_, at) =>
      shares.subarray(3 * at, 3 * at + 3).reduce((sum, share) => sum + share, 0),
    );

    expect(Math.min(...shares)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...sums)).toBeCloseTo(1);
    expect(Math.min(...sums)).toBeCloseTo(1);
  });

  it('leaves out the lighter meshes that a body holds for far away', () => {
    const body = twoFaces().setIndex([0, 1, 2, 3, 4, 5, 0, 1, 2]);
    body.userData = { levels: [{ start: 3, count: 3, error: 0 }] };

    const spots = scatter(body, 20, { next: numbers(7), wantedAt: EVERYWHERE });

    expect(new Set(facesOf(spots))).toEqual(new Set([3]));
  });

  it('follows the index of a body whose faces share corners', () => {
    const body = twoFaces().setIndex([3, 4, 5]);

    const { corners } = scatter(body, 1, { next: numbers(7), wantedAt: EVERYWHERE });

    expect(Array.from(corners)).toEqual([3, 4, 5]);
  });

  it('answers the first corner for a body without a face', () => {
    const { corners } = scatter(new BufferGeometry(), 1, {
      next: numbers(7),
      wantedAt: EVERYWHERE,
    });

    expect(Array.from(corners)).toEqual([0, 0, 0]);
  });
});
