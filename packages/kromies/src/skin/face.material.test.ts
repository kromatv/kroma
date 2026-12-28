import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { MOODS, type Mood } from '../feeling/moods';
import { FaceMaterial } from './face.material';
import { shaderOf } from './shaders.fixture';

const PIECES = {
  vertex: '#include <begin_vertex>',
  fragment:
    '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>',
};

function showing(mood: Mood, seconds = 0) {
  const face = new FaceMaterial('coco', 1);
  face.feel(MOODS[mood], seconds);
  return shaderOf(face, PIECES);
}

describe('FaceMaterial', () => {
  it('paints the features on the cushion', () => {
    const { vertexShader, fragmentShader } = showing('calm');

    expect(vertexShader).toContain('vAt = position.xy');
    expect(fragmentShader).toContain('features(cushion(vAt, vShade), vAt)');
    expect(fragmentShader).not.toContain('#include <roughnessmap_fragment>');
  });

  it.each([
    ['ouch', { uSqueeze: 1 }],
    ['dizzy', { uSpiral: 1 }],
    ['love', { uHeart: 1 }],
    ['star', { uStar: 1 }],
    ['cry', { uCry: 1 }],
    ['sad', { uTear: 1 }],
  ] as const)('shows %s', (mood, expected) => {
    const { uniforms } = showing(mood);

    for (const [name, value] of Object.entries(expected)) {
      expect(uniforms).toHaveProperty(name, { value });
    }
  });

  it('is one program for every face, and none that another material may use', () => {
    const [coco, azu] = [new FaceMaterial('coco', 1), new FaceMaterial('azu', 1)];

    expect(azu.customProgramCacheKey()).toBe(coco.customProgramCacheKey());
    expect(coco.customProgramCacheKey()).not.toBe(
      new MeshStandardMaterial().customProgramCacheKey(),
    );
  });

  it('lets tears run on as time goes', () => {
    const { uniforms } = showing('cry', 0.4);

    expect(uniforms).toHaveProperty('uSeconds', { value: 0.4 });
  });
});
