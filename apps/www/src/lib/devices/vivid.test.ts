import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { vivid } from './vivid';

describe('vivid', () => {
  it('leaves a grey picture grey', () => {
    const { r, g, b } = vivid(new Color(0.5, 0.5, 0.5), new Color());

    expect([g, b]).toEqual([r, r].map((one) => expect.closeTo(one, 6)));
  });

  it('makes a colour stand out, and none less than nothing', () => {
    const light = vivid(new Color(0.8, 0.1, 0.05), new Color());

    expect(light.r / light.g).toBeGreaterThan(8);
    expect(Math.min(light.g, light.b)).toBeGreaterThanOrEqual(0);
  });

  it('dims a bright picture more than a dark one', () => {
    const [bright, dark] = [1, 0.1].map((one) => vivid(new Color(one, one, one), new Color()).r);

    expect(bright).toBeLessThan(0.5);
    expect(dark).toBeGreaterThan(0.08);
  });
});
