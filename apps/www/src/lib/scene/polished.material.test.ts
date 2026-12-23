import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { PolishedMaterial } from './polished.material';

describe('PolishedMaterial', () => {
  it('shows the colour of who stands on it, on top of its own light', () => {
    const material = new PolishedMaterial('#f4b642');
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <opaque_fragment>',
    };

    Reflect.apply(material.onBeforeCompile, material, [shader]);

    expect(shader.uniforms).toEqual({ uOwn: { value: new Color('#f4b642') } });
    expect(shader.vertexShader).toContain('vPlace = position;');
    expect(shader.fragmentShader).toContain('outgoingLight += mirrored();');
    expect(material.customProgramCacheKey()).toBe('polished');
  });
});
