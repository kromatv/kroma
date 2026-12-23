// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeController } from '../player.fixture';
import type { PlayerController } from '../types';
import { usePlayerNudges } from './use-player-nudges.hook';

function nudges(over: Partial<PlayerController>) {
  const { result } = renderHook(() => usePlayerNudges(fakeController(over)));
  return result;
}

describe('usePlayerNudges', () => {
  it('moves the volume one step from where it is, and says the level', () => {
    const setVolume = vi.fn();
    const result = nudges({ volume: 0.5, setVolume });

    act(() => result.current.stepVolume(1));

    expect(setVolume).toHaveBeenCalledWith(0.55);
    expect(result.current.flash).toMatchObject({ kind: 'volume', level: 0.55 });
  });

  it('stops at the loudest the controller allows', () => {
    const setVolume = vi.fn();
    const result = nudges({ volume: 1, volumeMax: 1, setVolume });

    act(() => result.current.stepVolume(1));

    expect(setVolume).toHaveBeenCalledWith(1);
  });

  it('shows the seek while one runs, over a volume just set', () => {
    const result = nudges({ cur: 100 });
    act(() => result.current.setVolume(0.2));

    act(() => result.current.seek(1, 'tap'));

    expect(result.current.flash).toMatchObject({ kind: 'seek', dir: 1 });
  });

  it('leaves nothing over the picture until a key moves something', () => {
    expect(nudges({}).current.flash).toBeNull();
  });
});
