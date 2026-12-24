import { ShaderMaterial, Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { rendererByHand } from '#site/lib/scene/renderer.fixture';
import { TelevisionLight } from './television-light';

const KROMIE = new Vector4(0.5, -0.5, 1, 0.3);

describe('TelevisionLight', () => {
  it('gives the wall, the glass and the floor the film that it draws', () => {
    const light = new TelevisionLight(new ShaderMaterial(), []);
    const { drawn, asked } = rendererByHand({ wide: 1, tall: 1 });

    asked((gl) => light.draw(gl));

    const [air, haze, spill] = [light.air, light.haze, light.spill].map((one) => one.uniforms);
    expect(drawn[0]?.target).toHaveProperty('texture', air?.uFilm?.value);
    expect([haze?.uFilm, spill?.uFilm]).toEqual([air?.uFilm, air?.uFilm]);
  });

  it('keeps the light from the floor behind three things at most', () => {
    const one = new TelevisionLight(new ShaderMaterial(), [KROMIE]);
    const four = new TelevisionLight(
      new ShaderMaterial(),
      Array.from({ length: 4 }, () => KROMIE),
    );

    const [alone, , nobody] = one.spill.uniforms.uBefore?.value ?? [];

    expect(alone).toBe(KROMIE);
    expect(nobody.w).toBe(0);
    expect(four.spill.uniforms.uBefore?.value).toHaveLength(3);
  });

  it('gives all of it back', () => {
    const light = new TelevisionLight(new ShaderMaterial(), []);
    const gone = vi.fn();
    for (const material of [light.air, light.haze, light.spill]) {
      material.addEventListener('dispose', gone);
    }

    light.dispose();

    expect(gone).toHaveBeenCalledTimes(3);
  });
});
