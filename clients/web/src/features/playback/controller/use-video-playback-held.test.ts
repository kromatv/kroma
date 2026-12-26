// @vitest-environment jsdom
import { ItemId } from '@kromatv/client/media';
import { fakeVideo } from '@kromatv/core/test';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  attachMediaSource,
  bindMediaEvents,
  useVideoPlayback,
} from '#web/features/playback/controller/mocked-video-playback.fixture';
import {
  H,
  installHarness,
  movie,
  settle,
} from '#web/features/playback/controller/use-video-playback.fixture';
import type { HeldStart } from '#web/features/playback/engine/video-engine';

installHarness();

const attachedFrom = () => vi.mocked(attachMediaSource).mock.lastCall?.[0].startSec;
const boundAutoplay = () => vi.mocked(bindMediaEvents).mock.lastCall?.[1].autoplay;

async function opened(held?: HeldStart) {
  const view = renderHook(() => useVideoPlayback(movie(), held));
  view.result.current.videoRef.current = fakeVideo().el;
  await settle();
  return view;
}

describe('useVideoPlayback held', () => {
  it('opens a held viewing paused', async () => {
    const { result } = await opened({ atSec: 30 });

    expect(result.current.playing).toBe(false);
  });

  it('opens a viewing that is not held playing', async () => {
    const { result } = await opened();

    expect(result.current.playing).toBe(true);
  });

  it('opens a held stream where it is held', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };

    const { result } = await opened({ atSec: 30 });

    expect(result.current.anchor).toBe(30);
    expect(attachedFrom()).toBe(30);
  });

  it('opens a held viewing without reading the progress of the account', async () => {
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 600_000, durationMs: 100_000 });

    const { result } = await opened({ atSec: 30 });

    expect(H.itemProgress).not.toHaveBeenCalled();
    expect(result.current.anchor).toBe(30);
  });

  it('keeps a held viewing paused on the element a seek opens', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = await opened({ atSec: 30 });

    act(() => {
      result.current.seekTo(80);
    });
    await settle();

    expect(result.current.anchor).toBe(80);
    expect(boundAutoplay()).toBe(false);
  });

  it('opens the next title where it is held, as long as the last while nobody knows', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result, rerender } = renderHook((item) => useVideoPlayback(item, { atSec: 30 }), {
      initialProps: movie(),
    });
    await settle();
    act(() => {
      result.current.seekTo(80);
    });

    rerender(movie({ id: ItemId.parse('m2'), durationMs: 0 }));
    await settle();

    expect(result.current).toMatchObject({ anchor: 30, dur: 100 });
  });

  it('starts a viewing that is not held on the element a seek opens', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = await opened();

    act(() => {
      result.current.seekTo(80);
    });
    await settle();

    expect(boundAutoplay()).toBe(true);
  });
});
