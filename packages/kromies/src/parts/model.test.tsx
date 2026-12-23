// @vitest-environment jsdom
import { Suspense } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { ArrivedContext } from '../stage/arrived.context';
import { perform } from '../stage/theatre.fixture';
import { Model } from './model.component';

async function besideASlowHat({ arrived }: { arrived: boolean }): Promise<boolean | undefined> {
  vi.spyOn(GLTFLoader.prototype, 'load').mockReturnValue(undefined);
  const { state } = await perform(
    <Suspense fallback={<group />}>
      <ArrivedContext value={arrived}>
        <group name="body" />
        <Model src={`hat-${arrived}.glb`} />
      </ArrivedContext>
    </Suspense>,
  );
  return state.scene.getObjectByName('body')?.visible;
}

describe('Model', () => {
  it('comes later to a body that is there already', async () => {
    expect(await besideASlowHat({ arrived: true })).toBe(true);
  });

  it('holds back a body that has not arrived yet', async () => {
    expect(await besideASlowHat({ arrived: false })).not.toBe(true);
  });
});
