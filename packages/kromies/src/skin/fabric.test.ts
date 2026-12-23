import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { finished } from './fabric';
import { FurMaterial } from './fur.material';
import { FULL } from './groom';
import { shaderOf } from './shaders.fixture';
import { SkinMaterial } from './skin.material';

const REFLECTIONS = '#include <lights_fragment_maps>';
const LOOK = { hairs: FULL, lamps: 1 };

type Settings = ConstructorParameters<typeof MeshStandardMaterial>[0];

function hatOf(settings: Settings, { wide = 0.1, look = LOOK } = {}) {
  const part = new Mesh(new BoxGeometry(wide, 0.1, 0.1), new MeshStandardMaterial(settings));
  finished(new Group().add(part), look);
  return part;
}

describe('finished', () => {
  it('grows fur in its own colour on a part called fluff', () => {
    const pompom = hatOf({ name: 'fluff', color: '#ff6a4d' });

    const [grown] = pompom.children;

    expect(pompom.material).toBeInstanceOf(SkinMaterial);
    expect(grown).toHaveProperty('geometry.instanceCount', 5200);
    expect(grown).toHaveProperty('material', expect.any(FurMaterial));
    expect(shaderOf(pompom.material, {}).uniforms).toHaveProperty(
      'uDye.value',
      new Color('#ff6a4d'),
    );
  });

  it('grows more of it on a cuff, and fewer where the Kromie has fewer', () => {
    const [full] = hatOf({ name: 'fluff' }, { wide: 0.3 }).children;
    const [half] = hatOf(
      { name: 'fluff' },
      { wide: 0.3, look: { hairs: FULL / 2, lamps: 1 } },
    ).children;

    expect(full).toHaveProperty('geometry.instanceCount', 16_000);
    expect(half).toHaveProperty('geometry.instanceCount', 8000);
  });

  it.each([
    ['cloth', { metalness: 0, roughness: 0.9 }, false],
    ['gold', { metalness: 1, roughness: 0.6 }, true],
    ['glass', { metalness: 0, roughness: 0.1 }, true],
  ])('lets %s reflect the room only when it shines', (_name, settings, isShiny) => {
    const part = hatOf(settings);

    const { fragmentShader } = shaderOf(part.material, { fragment: REFLECTIONS });

    expect(fragmentShader.includes(REFLECTIONS)).toBe(isShiny);
  });

  it('lets the eyes be seen through the red and blue of 3D glasses, and not through shades', () => {
    const [red, dark] = [
      hatOf({ name: 'lens', color: '#ff2020', roughness: 0.1 }),
      hatOf({ name: 'lens', color: '#101014', roughness: 0.1 }),
    ];

    expect([red.material.transparent, dark.material.transparent]).toEqual([true, false]);
  });

  it('leaves a part alone that has another kind of material', () => {
    const part = new Mesh(new BoxGeometry(), [new MeshStandardMaterial()]);

    finished(part, LOOK);

    expect(part.material).toHaveLength(1);
  });
});
