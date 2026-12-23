import { Texture, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { ScreenPicture } from './screen-picture';

const OUTLINE = { wide: 1, tall: 0.6, round: 0.02 };

describe('ScreenPicture', () => {
  it('has the corners of its device, also where the two below are others', () => {
    const [tablet, laptop] = [
      new ScreenPicture(OUTLINE),
      new ScreenPicture({ ...OUTLINE, below: 0.001 }),
    ];

    expect(tablet.uniforms.uOutline?.value).toEqual(new Vector4(1, 0.6, 0.02, 0.02));
    expect(laptop.uniforms.uOutline?.value).toEqual(new Vector4(1, 0.6, 0.02, 0.001));
  });

  it('lets one picture give way to the next, little by little', () => {
    const [first, second] = [new Texture(), new Texture()];
    const screen = new ScreenPicture(OUTLINE);
    screen.show(first, 10);

    screen.show(second, 0.1);

    expect(screen.uniforms.uBefore?.value).toBe(first);
    expect(screen.shown.value).toBe(second);
    expect(screen.uniforms.uNew?.value).toBeCloseTo(0.393, 3);
  });

  it('keeps what it shows while the next picture is not there', () => {
    const first = new Texture();
    const screen = new ScreenPicture(OUTLINE);
    screen.show(first, 10);

    screen.show(undefined, 0.1);

    expect(screen.shown.value).toBe(first);
  });
});
