// @vitest-environment jsdom
import { Mesh } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Kromie } from '../kromie';
import { modelsFromDisk, perform } from './theatre.fixture';

beforeEach(() => modelsFromDisk());

describe('Kromie.Set', () => {
  it('lets a Kromie stand in the group that carries it, with as much fur as asked', async () => {
    const { state } = await perform(
      <Kromie.Set layers={6}>
        <group position-x={2} name="bench">
          <Kromie.Root who="kiwi" move="sit" />
        </group>
      </Kromie.Set>,
    );

    const bench = state.scene.getObjectByName('bench');
    const fur = bench?.getObjectByName('fur');

    expect(bench?.children[0]?.position.x).toBe(0);
    expect(fur).toBeInstanceOf(Mesh);
    expect(fur).toHaveProperty('geometry.instanceCount', 6);
  });
});
