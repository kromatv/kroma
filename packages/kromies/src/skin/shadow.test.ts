import { DataTexture } from 'three';
import { describe, expect, it } from 'vitest';
import { Shadow } from './shadow';

const SIDE = 64;

function darknessAt(shadow: Shadow, x: number, y: number): number {
  const { map } = shadow.material;
  const pixels = map instanceof DataTexture ? map.image.data : null;
  return pixels?.[4 * (y * SIDE + x) + 3] ?? Number.NaN;
}

describe('Shadow', () => {
  it('is dark in the middle, half as dark half way, and gone at the edge', () => {
    const shadow = new Shadow(1, 1);

    const across = [0, 16, 32, 47, 63].map((x) => darknessAt(shadow, x, 32));

    expect(across).toEqual([0, 133, 255, 133, 0]);
  });

  it('is as dark on every side', () => {
    const shadow = new Shadow(1, 1);

    expect(darknessAt(shadow, 32, 16)).toBe(darknessAt(shadow, 16, 32));
    expect(darknessAt(shadow, 31, 47)).toBe(darknessAt(shadow, 47, 31));
  });

  it('lies on the ground, drawn before what stands on it', () => {
    const shadow = new Shadow(0.4, 0.2);

    expect(shadow.scale.toArray()).toEqual([0.4, 1, 0.2]);
    expect(shadow.position.y).toBeCloseTo(0.0015, 6);
    expect(shadow.renderOrder).toBe(-1);
    expect(shadow.material).toMatchObject({ transparent: true, depthWrite: false });
  });
});
