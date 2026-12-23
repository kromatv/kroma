import { Color, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENES } from '#site/lib/reel';
import { Films } from './films';

function shownBy({ uniforms }: Films) {
  const { uBefore, uFilm, uNew } = uniforms;
  return [uBefore?.value, uFilm?.value, uNew?.value];
}

describe('Films', () => {
  it('opens on the first film, in its light', () => {
    const films = new Films(new Texture());

    films.step(1);

    expect(shownBy(films)).toEqual([0, 0, 1]);
    expect(films.light.getHex()).toBe(new Color(SCENES[0]?.light).getHex());
  });

  it('goes over to the next film after six seconds, and its light with it', () => {
    const films = new Films(new Texture());
    films.step(5.9);

    films.step(0.2);

    const [before, film, fresh] = shownBy(films);
    expect([before, film]).toEqual([0, 1]);
    expect(fresh).toBeCloseTo(1 - Math.exp(-1), 5);
    films.step(5);
    expect(films.light.getHex()).toBe(new Color(SCENES[1]?.light).getHex());
  });

  it('starts again after the last one', () => {
    const films = new Films(new Texture());
    films.step(6 * SCENES.length - 1);

    films.step(2);

    expect(shownBy(films).slice(0, 2)).toEqual([SCENES.length - 1, 0]);
  });
});
