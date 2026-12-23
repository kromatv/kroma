import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { glowMaterial, rimMaterial, shaftMaterial } from './stage-light';
import { TIME } from './time';

const isWheel = (value: Color[]) => value.map((color) => `#${color.getHexString()}`);

describe('the light of a stage', () => {
  it('has the six colours of the ring, in their order', () => {
    const { uWheel } = rimMaterial().uniforms;

    expect(isWheel(uWheel?.value)).toEqual(WHEEL_COLORS.map((color) => color.toLowerCase()));
  });

  it('moves with the clock that every scene shares', () => {
    const lights = [rimMaterial(), glowMaterial(1), shaftMaterial('#ffffff', 0)];

    expect(lights.map(({ uniforms }) => uniforms.uTime === TIME)).toEqual([true, true, true]);
  });

  it('starts its glow where the podium ends', () => {
    expect(glowMaterial(0.62).uniforms.uRadius?.value).toBe(0.62);
  });

  it('is added to the page behind it and hides nothing', () => {
    const lights = [glowMaterial(1), shaftMaterial('#ffffff', 0)];

    expect(lights.every((light) => light.premultipliedAlpha && !light.depthWrite)).toBe(true);
  });

  it('gives each lamp its own colour, dimmed, and its own moment', () => {
    const { uColor, uPhase } = shaftMaterial('#ff0000', 3).uniforms;

    expect(uColor?.value.r).toBeCloseTo(new Color('#ff0000').r * 0.3);
    expect(uPhase?.value).toBe(3);
  });
});
