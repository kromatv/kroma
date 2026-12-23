// @vitest-environment jsdom
import type { ComponentType } from 'react';
import { PointLight } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { ScreenGlow } from '#site/lib/devices/screen-glow';
import { SCENES } from '#site/lib/reel';
import { LiveContinue } from './live-continue.component';

vi.mock('#site/components/scene/on-stage', () => ({
  onStage: (_framings: unknown, Things: ComponentType) => Things,
}));

const [SPRING = expect.unreachable('no film')] = SCENES;

beforeEach(() => propsByHand());

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiveContinue', () => {
  it('takes the light from the television to the phone with the film', async () => {
    const film = document.createElement('video');
    film.currentTime = 8;
    const { state, wait } = await perform(
      <LiveContinue film={film} scene={SPRING} isPlaying begin={() => () => undefined} />,
    );
    const [lamp] = state.scene.getObjectsByProperty('isPointLight', true);
    const { color } = lamp instanceof PointLight ? lamp : expect.unreachable('no television');
    const [glow = expect.unreachable('no phone')] = materials(state.scene, ScreenGlow);
    await wait(0.1);
    const before = { television: color.r, phone: glow.uniforms.uColor?.value.r };

    await wait(8);

    expect(color.r).toBeLessThan(before.television / 4);
    expect(glow.uniforms.uColor?.value.r).toBeGreaterThan(4 * before.phone);
  });
});
