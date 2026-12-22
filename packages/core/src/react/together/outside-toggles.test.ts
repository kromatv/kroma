// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type PlayerToggle, useOutsideToggles } from './outside-toggles.hook';
import { startedSession } from './room.fixture';

afterEach(cleanup);

function toggled() {
  const listeners = new Set<(now: PlayerToggle) => void>();
  const onToggle = (listener: (now: PlayerToggle) => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const tell = (now: PlayerToggle) => {
    for (const listener of listeners) {
      listener(now);
    }
  };
  return { player: { onToggle }, listeners, tell };
}

describe('useOutsideToggles', () => {
  it.each(['play', 'pause'] as const)('asks the room for a %s made on the player', (now) => {
    const { session } = startedSession();
    const asked = vi.spyOn(session, now);
    const { player, tell } = toggled();
    renderHook(() => useOutsideToggles(session, { player, away: false }));

    act(() => tell(now));

    expect(asked).toHaveBeenCalledOnce();
    session.stop();
  });

  it('hears nothing while the player is away', () => {
    const { session } = startedSession();
    const { player, listeners } = toggled();
    const view = renderHook(({ away }) => useOutsideToggles(session, { player, away }), {
      initialProps: { away: false },
    });
    expect(listeners.size).toBe(1);

    view.rerender({ away: true });

    expect(listeners.size).toBe(0);
    session.stop();
  });

  it('hears nothing without a session', () => {
    const { player, listeners } = toggled();

    renderHook(() => useOutsideToggles(null, { player, away: false }));

    expect(listeners.size).toBe(0);
  });
});
