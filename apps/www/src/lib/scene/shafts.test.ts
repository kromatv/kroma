import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { acrossAt, HANGS, SHAFTS, shoneOn, widthAt } from './shafts';

const [CORAL = expect.unreachable('no lamp')] = SHAFTS;

const lightAt = (x: number, y: number, z: number) =>
  shoneOn(new Vector3(x, y, z), new Color('#000000'));

describe('the lamps of the stage', () => {
  it('shine where they lean to, wider the lower it is', () => {
    expect(acrossAt(CORAL, HANGS.high)).toBe(CORAL.at);
    expect(acrossAt(CORAL, 0)).toBeLessThan(CORAL.at);
    expect(widthAt(0)).toBeGreaterThan(widthAt(1));
  });

  it('give their colour to a thing that goes through them', () => {
    const own = new Color(CORAL.color);

    const light = lightAt(acrossAt(CORAL, 1.2), 1.2, HANGS.back);

    expect(light.r / light.b).toBeCloseTo(own.r / own.b, 0);
  });

  it('leave alone what is beside them or close to the reader', () => {
    expect(lightAt(9, 1, HANGS.back).r).toBeCloseTo(0);
    expect(lightAt(0, 1, -HANGS.back).r).toBe(0);
  });
});
