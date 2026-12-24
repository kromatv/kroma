// @vitest-environment jsdom
import type { ComponentType, ReactNode } from 'react';
import { DirectionalLight, ShaderMaterial, type Vector4 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { PlayerPicture } from '#site/lib/screens/player-picture';
import { LiveMood } from './live-mood.component';

vi.mock('#site/components/scene/on-stage', () => ({
  onStage: (_framings: unknown, Things: ComponentType) => Things,
}));

vi.mock('@kromatv/kromies', () => ({
  Kromie: {
    Set: ({ children }: { children: ReactNode }) => children,
    Root: () => null,
    Popcorn: () => null,
    CinemaGlasses: () => null,
  },
}));

async function room({ isPlaying }: { isPlaying: boolean }) {
  const film = document.createElement('video');
  const { state, wait } = await perform(
    <LiveMood film={film} isPlaying={isPlaying} begin={() => () => undefined} />,
  );
  await wait(1);
  await wait(4);
  const [lamp] = state.scene.getObjectsByProperty('isDirectionalLight', true);
  const [screen] = materials(state.scene, PlayerPicture);
  return {
    scene: state.scene,
    lamps: lamp instanceof DirectionalLight ? lamp.intensity : expect.unreachable('no lamp'),
    bar: screen?.uniforms.uBar?.value,
  };
}

beforeEach(() => propsByHand());

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiveMood', () => {
  it('lets the lamps and the bar of the player go while the film plays', async () => {
    const waiting = await room({ isPlaying: false });
    const playing = await room({ isPlaying: true });

    expect(playing.lamps).toBeLessThan(waiting.lamps);
    expect([waiting.bar, playing.bar]).toEqual([1, 0]);
  });

  it('has a Kromie to each side that keeps the light of the film from the floor', async () => {
    const { scene } = await room({ isPlaying: true });

    const balls = materials(scene, ShaderMaterial).flatMap<Vector4>(
      ({ uniforms }) => uniforms.uBefore?.value ?? [],
    );

    expect(balls.slice(0, 2).map(({ x }) => Math.sign(x))).toEqual([-1, 1]);
  });
});
