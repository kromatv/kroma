import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lightTheTray, ON_THE_TRAY, TABLET_LIGHT } from './tablet';

describe('the light of the tablet in the cabin', () => {
  it('comes from where the tablet stands', () => {
    const { uFromTheCabin } = TABLET_LIGHT;

    const middle = new Vector3(...ON_THE_TRAY.at).applyMatrix4(uFromTheCabin.value);

    expect(middle.length()).toBeCloseTo(0);
  });

  it('has the colour of the film', () => {
    lightTheTray(new Color(0.1, 0.2, 0.7));

    const { r, g, b } = TABLET_LIGHT.uTablet.value;
    expect(b).toBeGreaterThan(3 * g);
    expect(g).toBeGreaterThan(r);
  });
});
