// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));

const cast = vi.hoisted(() => ({
  active: null as { id: string; name: string } | null,
  playOn: vi.fn(async (): Promise<string | null> => null),
}));
vi.mock('@kromatv/ui', () => ({ useCast: () => cast }));

const { usePlay } = await import('./play.hook');

beforeEach(() => {
  push.mockClear();
  cast.playOn.mockClear().mockResolvedValue(null);
  cast.active = null;
});

describe('with no TV connected', () => {
  it('opens this phone’s player', async () => {
    const { result } = renderHook(() => usePlay());
    expect(result.current.device).toBeNull();

    await result.current.play('item-1');

    expect(cast.playOn).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/player/item-1');
  });
});

describe('while driving a TV', () => {
  beforeEach(() => {
    cast.active = { id: 'tv-salon-01', name: 'Salon' };
  });

  it('starts the title THERE and opens the remote', async () => {
    const { result } = renderHook(() => usePlay());
    expect(result.current.device?.name).toBe('Salon');

    await result.current.play('item-1', 42_000);

    expect(cast.playOn).toHaveBeenCalledWith('tv-salon-01', 'item-1', { positionMs: 42_000 });
    expect(push).toHaveBeenCalledWith('/cast');
    expect(push).not.toHaveBeenCalledWith('/player/item-1');
  });

  it('resumes from the account’s own position when none is given', async () => {
    const { result } = renderHook(() => usePlay());
    await result.current.play('item-1');
    expect(cast.playOn).toHaveBeenCalledWith('tv-salon-01', 'item-1', { positionMs: 0 });
  });

  it('plays here when the set refuses, rather than doing nothing at all', async () => {
    cast.playOn.mockResolvedValue('cast.gone');
    const { result } = renderHook(() => usePlay());

    await result.current.play('item-1');

    expect(push).toHaveBeenCalledWith('/player/item-1');
    expect(push).not.toHaveBeenCalledWith('/cast');
  });
});
