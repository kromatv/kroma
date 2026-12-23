import { ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { rendererByHand } from '#site/lib/scene/renderer.fixture';
import { filmAir } from './film-air';
import { FilmMirror } from './film-mirror';

describe('FilmMirror', () => {
  it('draws what the television shows once more, small, and leaves the page as it was', () => {
    const mirror = new FilmMirror(new ShaderMaterial());
    const { drawn, asked, target } = rendererByHand({ wide: 1, tall: 1 });

    asked((gl) => mirror.draw(gl));

    expect(drawn).toHaveLength(1);
    expect(drawn[0]?.target).toBeInstanceOf(WebGLRenderTarget);
    expect(drawn[0]?.target).toHaveProperty('texture', mirror.shown.value);
    expect(target()).toBeNull();
  });

  it('gives its small picture back', () => {
    const mirror = new FilmMirror(new ShaderMaterial());
    const gone = vi.spyOn(WebGLRenderTarget.prototype, 'dispose');

    mirror.dispose();

    expect(gone).toHaveBeenCalledTimes(1);
    gone.mockRestore();
  });
});

describe('filmAir', () => {
  it('takes its light from the film, around a television of this size', () => {
    const { shown } = new FilmMirror(new ShaderMaterial());

    const air = filmAir(shown, { wide: 2, tall: 1, round: 0 });

    expect(air.uniforms.uFilm).toBe(shown);
    expect(air.uniforms.uHalf?.value).toEqual(new Vector2(1, 0.5));
  });
});
