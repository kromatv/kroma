import { describe, expect, it } from 'vitest';
import { HEIGHT } from './pixel';
import { plushOf } from './plush';
import { shaderOf } from './shaders.fixture';

const PIECES = {
  vertex: '#include <begin_vertex>\n#include <project_vertex>',
  fragment:
    '#include <color_fragment>\n#include <lights_fragment_maps>\n#include <opaque_fragment>',
};

describe('plushOf', () => {
  it('grows the hairs of a Kromie and paints them with the lamps behind', () => {
    const { fur } = plushOf('coco', 1);

    const { vertexShader, fragmentShader, uniforms } = shaderOf(fur, PIECES);

    expect(vertexShader).toContain('vec3 dye(');
    expect(vertexShader).not.toContain('#include <begin_vertex>');
    expect(fragmentShader).toContain('behind(');
    expect(fragmentShader).not.toContain('#include <lights_fragment_maps>');
    expect(uniforms).toMatchObject({ uFur: { value: 0.0135 }, uHeight: HEIGHT });
  });

  it('paints the skin in the colours of the fur over it', () => {
    const { fur, skin } = plushOf('kiwi', 1);

    const painted = shaderOf(skin, PIECES);
    const { uniforms } = shaderOf(fur, PIECES);

    expect(painted.fragmentShader).toContain('mix(undercoat(dyed), dyed, vBare)');
    expect(painted.fragmentShader).toContain('vec3 dye(');
    expect(uniforms).toHaveProperty('uLimb', Reflect.get(painted.uniforms, 'uLimb'));
  });

  it('lets the lamps behind it reach the skin between the hairs', () => {
    const { skin } = plushOf('kiwi', 1);

    const { fragmentShader, uniforms } = shaderOf(skin, PIECES);

    expect(fragmentShader).toContain('(1.0 - vBare) * behind(');
    expect(uniforms).toHaveProperty('uFromLeft');
  });

  it('brings the skin closer to the ends of hairs as short as a pixel', () => {
    const { fur, skin } = plushOf('kiwi', 1);

    const { vertexShader, uniforms } = shaderOf(skin, PIECES);

    expect(vertexShader).toContain('transformed += normal * uFur');
    expect(uniforms).toMatchObject({
      uFur: { value: fur.long },
      uWide: { value: fur.wide },
      uHeight: HEIGHT,
    });
  });

  it('shares one program between the Kromies, and one between their skins', () => {
    const [coco, vio] = [plushOf('coco', 1), plushOf('vio', 1)];

    expect(coco.fur.customProgramCacheKey()).toBe(vio.fur.customProgramCacheKey());
    expect(coco.skin.customProgramCacheKey()).toBe(vio.skin.customProgramCacheKey());
    expect(coco.fur.customProgramCacheKey()).not.toBe(coco.skin.customProgramCacheKey());
  });
});
