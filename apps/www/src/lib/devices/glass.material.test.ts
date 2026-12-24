import { describe, expect, it } from 'vitest';
import { BOXES } from '#site/lib/scene/studio';
import { GlassMaterial } from './glass.material';

describe('GlassMaterial', () => {
  it('reflects every lamp of the studio, and only adds light to the picture', () => {
    const glass = new GlassMaterial();

    const lamps = glass.fragmentShader.match(/light \+= lampIn\(back, vec3/g);

    expect(lamps).toHaveLength(BOXES.length);
    expect(glass).toMatchObject({ transparent: true, depthWrite: false });
  });

  it('has each lamp where it hangs, by half its size', () => {
    const [{ at, wide, tall } = expect.unreachable('no lamp')] = BOXES;

    const { fragmentShader } = new GlassMaterial();

    expect(fragmentShader).toContain(`vec3(${at.map((one) => one.toFixed(4)).join(', ')})`);
    expect(fragmentShader).toContain(`vec2(${(wide / 2).toFixed(4)}, ${(tall / 2).toFixed(4)})`);
  });
});
