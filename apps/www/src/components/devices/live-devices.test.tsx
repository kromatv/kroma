// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { TelevisionPicture } from '#site/lib/devices/television';
import { LiveDevices } from './live-devices.component';

vi.mock('#site/components/scene/stage-canvas.component', () => ({
  StageCanvas: ({ children }: { children: ReactNode }) => children,
}));

function devices(size: { width: number; height: number }) {
  const begin = vi.fn(() => () => undefined);
  const film = document.createElement('video');
  const stage = perform(<LiveDevices film={film} on={0} begin={begin} isHeld={false} />, size);
  return { begin, stage };
}

beforeEach(() => propsByHand());

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiveDevices', () => {
  it.each([
    ['wide', { width: 800, height: 400 }, 3],
    ['tall', { width: 300, height: 400 }, 1],
  ])('has only the devices that a %s stage has room for', async (_, size, count) => {
    const { state } = await devices(size).stage;

    expect(materials(state.scene, TelevisionPicture)).toHaveLength(1);
    expect(materials(state.scene, ScreenPicture)).toHaveLength(count);
  });

  it('starts the film once they are there', async () => {
    const { begin, stage } = devices({ width: 800, height: 400 });
    await stage;

    await vi.waitFor(() => expect(begin).toHaveBeenCalledTimes(1));
  });
});
