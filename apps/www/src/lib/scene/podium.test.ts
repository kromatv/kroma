import { describe, expect, it } from 'vitest';
import { podiumOf } from './podium';

describe('podiumOf', () => {
  it('stands under the ground of its group, with its light around it', () => {
    const { body, rim, glow } = podiumOf(0.5, 0.2);
    for (const part of [body, rim, glow]) {
      part.computeBoundingBox();
    }

    expect(body.boundingBox?.max.y).toBeCloseTo(0, 5);
    expect(body.boundingBox?.min.y).toBeCloseTo(-0.2, 5);
    expect(rim.boundingBox?.max.x).toBeGreaterThan(0.5);
    expect(glow.boundingBox?.max.x).toBeGreaterThan(1.5);
  });
});
