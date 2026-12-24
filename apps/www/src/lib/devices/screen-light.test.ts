import { Color, Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ScreenGlow } from './screen-glow';
import { ScreenLight } from './screen-light';

const SCREEN = { wide: 2, tall: 1, round: 0 };
const RED = new Color(0.8, 0.1, 0.1);

describe('ScreenLight', () => {
  it('shines out of the screen, in the colour of the picture', () => {
    const lamp = new ScreenLight(SCREEN);

    lamp.shine(RED, 3);

    expect(lamp.getWorldDirection(new Vector3()).z).toBeCloseTo(-1);
    expect(lamp.color.r).toBeGreaterThan(5 * lamp.color.b);
    expect(lamp.intensity).toBe(3);
  });

  it('is as large as its screen is in the scene', () => {
    const lamp = new ScreenLight(SCREEN);
    const device = new Group().add(lamp);
    device.scale.setScalar(1.5);

    lamp.shine(RED, 1);

    expect([lamp.width, lamp.height]).toEqual([3, 1.5]);
  });
});

describe('ScreenGlow', () => {
  it('has the colour of the picture around a screen of this size', () => {
    const glow = new ScreenGlow(SCREEN);

    glow.shine(RED, 2);
    const strong = glow.uniforms.uColor?.value.clone();
    glow.shine(RED, 1);

    expect(glow.uniforms.uHalf?.value.toArray()).toEqual([1, 0.5]);
    expect(strong.r).toBeCloseTo(2 * glow.uniforms.uColor?.value.r);
    expect(strong.r).toBeGreaterThan(5 * strong.b);
  });
});
