import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { glowMaterial, rimMaterial, shaftMaterial } from './stage-light';
import { TIME } from './time';

describe('the light of a stage', () => {
  it('has the colour of who stands on the step', () => {
    const own = new Color('#f4b642');

    expect(rimMaterial('#f4b642').uniforms.uColor?.value).toEqual(own);
    expect(glowMaterial('#f4b642', 0.62).uniforms).toMatchObject({
      uColor: { value: own },
      uRadius: { value: 0.62 },
    });
  });

  it('moves its shafts with the clock that every scene shares', () => {
    expect(shaftMaterial('#ffffff', 0).uniforms.uTime).toBe(TIME);
  });

  it('is added to the page behind it and hides nothing', () => {
    const lights = [glowMaterial('#ffffff', 1), shaftMaterial('#ffffff', 0)];

    expect(lights.every((light) => light.premultipliedAlpha && !light.depthWrite)).toBe(true);
  });

  it('gives each lamp its own colour, dimmed, and its own moment', () => {
    const { uColor, uPhase } = shaftMaterial('#ff0000', 3).uniforms;

    expect(uColor?.value.r).toBeCloseTo(new Color('#ff0000').r * 0.3);
    expect(uPhase?.value).toBe(3);
  });
});
