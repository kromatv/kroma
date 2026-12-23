import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { finished } from './fabric';
import { FurMaterial } from './fur.material';

const REFLECTIONS = '#include <lights_fragment_maps>';

function hatOf(settings: ConstructorParameters<typeof MeshStandardMaterial>[0], layers = 20) {
  const part = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial(settings));
  finished(new Group().add(part), layers);
  return part;
}

function shaderOf(material: MeshStandardMaterial) {
  const shader = { fragmentShader: REFLECTIONS, vertexShader: '', uniforms: {} };
  Reflect.apply(Reflect.get(material, 'onBeforeCompile'), material, [shader]);
  return shader;
}

describe('finished', () => {
  it('grows fur in its own colour on a part called fluff', () => {
    const pompom = hatOf({ name: 'fluff', color: '#ff6a4d' });

    const { uniforms } = shaderOf(pompom.material);

    expect(pompom.material).toBeInstanceOf(FurMaterial);
    expect(pompom.geometry).toHaveProperty('instanceCount', 16);
    expect(uniforms).toHaveProperty('uDye.value', new Color('#ff6a4d'));
  });

  it('grows no more layers than the body it is on', () => {
    const pompom = hatOf({ name: 'fluff' }, 8);

    expect(pompom.geometry).toHaveProperty('instanceCount', 8);
  });

  it.each([
    ['cloth', { metalness: 0, roughness: 0.9 }, ''],
    ['gold', { metalness: 1, roughness: 0.6 }, REFLECTIONS],
    ['glass', { metalness: 0, roughness: 0.1 }, REFLECTIONS],
  ])('lets %s reflect the room only when it shines', (_name, settings, expected) => {
    const part = hatOf(settings);

    const { fragmentShader } = shaderOf(part.material);

    expect(fragmentShader).toBe(expected);
  });
});
