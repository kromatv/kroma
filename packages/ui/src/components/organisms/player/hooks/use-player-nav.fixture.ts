import type { Direction } from '@kromatv/spatial-nav';
import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { controlOrder } from '#ui/components/organisms/player/lib/nav';
import { type PlayerFlags, WEB_FLAGS } from '#ui/components/organisms/player/types';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { type PlayerNavActions, usePlayerNav } from './use-player-nav.hook';

export function makeActions(over: Partial<PlayerNavActions> = {}): PlayerNavActions {
  return {
    togglePlay: vi.fn(),
    seekNudge: vi.fn(),
    onNext: vi.fn(),
    sheetHasItems: true,
    toggleMute: vi.fn(),
    togglePip: vi.fn(),
    toggleFullscreen: vi.fn(),
    onCast: vi.fn(),
    onExit: vi.fn(),
    ...over,
  };
}

interface Setup {
  flags?: PlayerFlags;
  playing?: boolean;
  actions?: PlayerNavActions;
}

export function nav({ flags = WEB_FLAGS, playing = false, actions = makeActions() }: Setup = {}) {
  const controls = controlOrder(flags, true);
  const view = renderHook(() => usePlayerNav({ playing, actions, controls }));
  const key = (k: RemoteKey) => act(() => view.result.current.handleKey(k));
  const press = (direction: Direction) => {
    let taken = false;
    act(() => {
      taken = view.result.current.chromeKey(direction);
    });
    return taken;
  };
  return { ...view, actions, key, press };
}
