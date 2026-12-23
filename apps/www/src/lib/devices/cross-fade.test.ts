import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { CrossFade } from './cross-fade';

describe('CrossFade', () => {
  it('lets a picture arrive over the one before it', () => {
    const fade = new CrossFade(5);
    const [first, second] = [new Texture(), new Texture()];
    fade.show(first, 10);

    fade.show(second, 0.1);
    const soon = fade.arrived.value;
    fade.show(second, 0.1);

    expect([fade.before.value, fade.shown.value]).toEqual([first, second]);
    expect(soon).toBeGreaterThan(0);
    expect(fade.arrived.value).toBeGreaterThan(soon);
    expect(fade.arrived.value).toBeLessThan(1);
  });

  it('has nothing before the first picture but itself', () => {
    const fade = new CrossFade(5);
    const first = new Texture();

    fade.show(first, 0);

    expect(fade.before.value).toBe(first);
  });

  it('goes on with the last picture when it is given none', () => {
    const fade = new CrossFade(5);
    const picture = new Texture();
    fade.show(picture, 0);

    fade.show(undefined, 10);

    expect(fade.shown.value).toBe(picture);
    expect(fade.arrived.value).toBeCloseTo(1);
  });
});
