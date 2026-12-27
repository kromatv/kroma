// @vitest-environment jsdom
import type { MediaItem } from '@kromatv/client/media';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  back: vi.fn(),
  home: vi.fn(),
  go: vi.fn(),
  swap: vi.fn(),
}));
const dock = vi.hoisted(() => ({ docked: null, dock: vi.fn(), undock: vi.fn() }));
vi.mock('#tv/shared/navigation/router', () => ({ useNav: () => nav }));
vi.mock('#tv/shared/playback/player-dock', () => ({ usePlayerDock: () => dock }));

import { useDockedPlayer } from './use-docked-player.hook';

const film = (id: string) => ({ id }) as MediaItem;

const player = (over: { docked: boolean }) =>
  renderHook(() => useDockedPlayer({ item: film('a'), ...over })).result.current;

describe('a player on screen', () => {
  it('docks itself and goes back when its window opens', () => {
    player({ docked: false }).onPipStart();

    expect(dock.dock).toHaveBeenCalledWith({ item: film('a') }, nav.back);
  });

  it('moves through the stack to leave or change title', () => {
    const onScreen = player({ docked: false });

    onScreen.leave();
    onScreen.home();
    onScreen.swap({ item: film('b') });

    expect(nav.back).toHaveBeenCalledOnce();
    expect(nav.home).toHaveBeenCalledOnce();
    expect(nav.swap).toHaveBeenCalledWith('player', { item: film('b') });
    expect(dock.undock).not.toHaveBeenCalled();
  });

  it('ignores a window closing', () => {
    player({ docked: false }).onPipStop(true);

    expect(nav.go).not.toHaveBeenCalled();
    expect(dock.undock).not.toHaveBeenCalled();
  });
});

describe('a docked player', () => {
  it('ignores its window opening again', () => {
    player({ docked: true }).onPipStart();

    expect(dock.dock).not.toHaveBeenCalled();
  });

  it('comes back to the front when its window closes on a playing film', () => {
    player({ docked: true }).onPipStop(true);

    expect(nav.go).toHaveBeenCalledWith('player', { item: film('a') });
    expect(dock.undock).not.toHaveBeenCalled();
  });

  it('ends the session when its window is dismissed', () => {
    player({ docked: true }).onPipStop(false);

    expect(dock.undock).toHaveBeenCalledOnce();
    expect(nav.go).not.toHaveBeenCalled();
  });

  it('ends the session instead of touching the screen being browsed', () => {
    const docked = player({ docked: true });

    docked.leave();
    docked.home();
    docked.swap({ item: film('b') });

    expect(dock.undock).toHaveBeenCalledTimes(3);
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.home).not.toHaveBeenCalled();
    expect(nav.swap).not.toHaveBeenCalled();
  });
});
