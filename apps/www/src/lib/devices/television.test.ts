import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { TelevisionPicture } from './television';

const showing = (picture: TelevisionPicture) => ({
  before: picture.uniforms.uBefore?.value,
  menu: picture.uniforms.uMenu?.value,
  arrived: picture.uniforms.uNew?.value,
});

describe('TelevisionPicture', () => {
  it('lets one menu give way to the next, little by little', () => {
    const [first, second] = [new Texture(), new Texture()];
    const picture = new TelevisionPicture(new Texture());
    picture.show(first, 10);
    expect(showing(picture)).toEqual({ before: first, menu: first, arrived: 1 });

    picture.show(second, 0.1);

    expect(showing(picture)).toMatchObject({ before: first, menu: second });
    expect(showing(picture).arrived).toBeCloseTo(0.451, 3);
  });

  it('keeps what it shows while there is no menu for the film', () => {
    const menu = new Texture();
    const picture = new TelevisionPicture(new Texture());
    picture.show(menu, 10);

    picture.show(undefined, 0.1);

    expect(showing(picture).menu).toBe(menu);
  });
});
