// @vitest-environment jsdom
import { fakeVideo } from '@kromatv/core/test';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  H,
  installHarness,
  kromaClientStub,
  movie,
  settle,
} from '#web/features/playback/controller/use-video-playback.fixture';
import type { HeldStart } from '#web/features/playback/engine/video-engine';

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  audioTracksOf: () => H.tracks,
  capabilities: () => ({}),
  MSE_CAPS: H.mseCaps,
  SAFARI_CAPS: H.safariCaps,
  masterNeedsAac: H.masterNeedsAac,
  selectEngine: () => H.decision,
}));

vi.mock('#web/features/playback/element/media-events', () => ({
  bindMediaEvents: vi.fn(() => () => {}),
}));

vi.mock('#web/features/playback/engine/video-engine', () => ({
  attachMediaSource: vi.fn(() => () => {}),
}));

vi.mock('#web/shared/lib/connection/api', () => ({ kromaClient: kromaClientStub }));
vi.mock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const original = await importOriginal<typeof import('#web/shared/lib/providers/web-runtime')>();
  const { createWebTestRuntime } = await import('#web/shared/lib/providers/web-runtime.fixture');
  const { QueryClient } =
    await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const cache = new QueryClient();
  const runtime = createWebTestRuntime(kromaClientStub(), () => cache);
  return { ...original, useWebRuntime: () => runtime, useKromaClient: () => runtime.client };
});

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: H.client, user: H.user }),
}));

const { useVideoPlayback } =
  await import('#web/features/playback/controller/use-video-playback.hook');
const { attachMediaSource } = await import('#web/features/playback/engine/video-engine');
const { bindMediaEvents } = await import('#web/features/playback/element/media-events');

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
