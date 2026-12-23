// @vitest-environment jsdom
import { Mesh } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Kromie } from '../kromie';
import { modelsFromDisk, perform } from './theatre.fixture';

beforeEach(() => modelsFromDisk());

describe('Kromie.Set', () => {
  it('lets a Kromie stand in the group that carries it, with as many hairs as asked', async () => {
    const { state } = await perform(
      <Kromie.Set hairs={600}>
        <group position-x={2} name="bench">
          <Kromie.Root who="kiwi" move="sit" />
        </group>
      </Kromie.Set>,
    );

    const bench = state.scene.getObjectByName('bench');
    const hairs = bench?.getObjectByName('hairs');

    expect(bench?.children[0]?.position.x).toBe(0);
    expect(hairs).toBeInstanceOf(Mesh);
    expect(hairs).toHaveProperty('geometry.instanceCount', 600);
  });

  it('puts the glow of a lamp behind one, in its own colour', async () => {
    const { state } = await perform(
      <Kromie.Set hairs={60}>
        <Kromie.Root who="kiwi" move="breathe">
          <Kromie.Halo />
        </Kromie.Root>
      </Kromie.Set>,
    );

    const glows: unknown[] = [];
    state.scene.traverse((part) => {
      if (part instanceof Mesh && part.material.uniforms?.uCool) {
        glows.push(part.material.uniforms.uCool.value);
      }
    });

    expect(glows).toHaveLength(1);
  });
});
