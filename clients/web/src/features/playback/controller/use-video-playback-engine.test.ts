// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeVideo,
  H,
  installHarness,
  kromaClientStub,
  movie,
  settle,
} from '#web/features/playback/controller/use-video-playback.fixture';
import { setWebEnginePref } from '#web/features/playback/engine/engine-pref';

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

const prepareShaka = vi.hoisted(() => vi.fn());
vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka }));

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

const lastAttach = () => {
  const calls = vi.mocked(attachMediaSource).mock.calls;
  const last = calls.at(-1)?.[0];
  if (!last) {
    throw new Error('expected attachMediaSource to have been called');
  }
  return last;
};

installHarness();

function render(item = movie()) {
  const view = renderHook(() => useVideoPlayback(item));
  const v = fakeVideo();
  view.result.current.videoRef.current = v as unknown as HTMLVideoElement;
  return { ...view, v };
}

const lastBind = () => vi.mocked(bindMediaEvents).mock.lastCall?.[1];
const boundAutoplay = () => lastBind()?.autoplay;

async function attached() {
  H.decision = { kind: 'direct', aacMaster: false };
  const { result } = render();
  await settle();
  const v = fakeVideo({ currentTime: 30 });
  result.current.videoRef.current = v as unknown as HTMLVideoElement;
  act(() => result.current.setEnginePref('direct'));
  await settle();
  return { result, v };
}

describe('useVideoPlayback preferred audio', () => {
  it('applies the account audio language once the session hydrates', async () => {
    H.user = { id: 'u1', audioLanguage: 'fr' };
    const { result } = render();
    await settle();
    expect(result.current.audioIndex).toBe(1); // the 'fra' track
  });

  it('leaves the default track alone when no track speaks the preferred language', async () => {
    H.user = { id: 'u1', audioLanguage: 'de' };
    const { result } = render();
    await settle();
    expect(result.current.audioIndex).toBe(0);
  });

  it('falls back to index 0 for a file that declares no audio track at all', async () => {
    H.tracks = [];
    const { result } = render();
    await settle();
    expect(result.current.audioIndex).toBe(0);
    expect(result.current.audioTracks).toEqual([]);
  });

  it('re-selecting the current track changes nothing', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = render();
    await settle();
    result.current.videoRef.current = fakeVideo({ currentTime: 42 }) as unknown as HTMLVideoElement;
    act(() => result.current.setAudio(0));
    await settle();
    expect(result.current.audioIndex).toBe(0);
    expect(result.current.anchor).toBe(0);
  });
});

describe('useVideoPlayback engine override', () => {
  it('persists the pick and re-anchors at the position it was made from', async () => {
    const { result } = render();
    await settle();
    result.current.videoRef.current = fakeVideo({
      currentTime: 30.9,
    }) as unknown as HTMLVideoElement;
    act(() => result.current.setEnginePref('remux'));
    await settle();
    expect(result.current.enginePref).toBe('remux');
    expect(result.current.anchor).toBe(30);
    expect(lastAttach().decision.kind).toBe('web-mse');
    expect(lastAttach().useShaka).toBe(false);
  });

  it('sends the shaka override through Shaka and the direct override to a bare element', async () => {
    const view = render();
    await settle();
    act(() => view.result.current.setEnginePref('shaka'));
    await settle();
    expect(lastAttach().decision.kind).toBe('web-mse');
    expect(lastAttach().useShaka).toBe(true);

    act(() => view.result.current.setEnginePref('direct'));
    await settle();
    expect(lastAttach().decision).toEqual({ kind: 'direct', aacMaster: false });
  });

  it('assumes a non-Safari environment when there is no navigator', async () => {
    vi.stubGlobal('navigator', undefined);
    H.decision = { kind: 'web-mse', aacMaster: false };
    render();
    await settle();
    expect(lastAttach().useNativeHls).toBe(false);
    expect(lastAttach().useShaka).toBe(true);
  });

  it('counts a master fed through Media Source as no source the element fetches itself', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };

    const { result } = render();
    await settle();

    expect(result.current.nativeSource).toBe(false);
  });

  it('counts direct play as a source the element fetches itself', async () => {
    const { result } = render();
    await settle();

    expect(result.current.nativeSource).toBe(true);
  });

  it('keeps Safari on native HLS unless Shaka is picked', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15',
    });
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = render();
    await settle();
    expect(lastAttach().useNativeHls).toBe(true);
    expect(lastAttach().useShaka).toBe(false);

    act(() => result.current.setEnginePref('shaka'));
    await settle();
    expect(lastAttach().useNativeHls).toBe(false);
    expect(lastAttach().useShaka).toBe(true);
  });
});

describe('useVideoPlayback before the server has answered', () => {
  it('fetches Shaka for a title it will remux', () => {
    prepareShaka.mockClear();
    H.decision = { kind: 'web-mse', aacMaster: false };

    render();

    expect(prepareShaka).toHaveBeenCalledTimes(1);
  });

  it('fetches no Shaka for a title it plays as it is, nor for hls.js', () => {
    prepareShaka.mockClear();
    H.decision = { kind: 'direct' };
    render();
    H.decision = { kind: 'web-mse', aacMaster: false };
    setWebEnginePref('remux');
    render();

    expect(prepareShaka).not.toHaveBeenCalled();
  });
});

describe('useVideoPlayback direct-play safety net', () => {
  it('re-anchors on the HLS master at the position a media error killed', async () => {
    const { result } = render();
    await settle();
    let onError: (() => void) | undefined;
    result.current.videoRef.current = fakeVideo({
      currentTime: 31.7,
      addEventListener: vi.fn((type: string, handler: () => void) => {
        if (type === 'error') {
          onError = handler;
        }
      }),
    }) as unknown as HTMLVideoElement;
    act(() => result.current.setAudio(1));
    await settle();

    expect(onError).toBeTypeOf('function');
    act(() => onError?.());
    await settle();
    expect(result.current.anchor).toBe(31);
    expect(lastAttach().decision.kind).toBe('web-mse');
  });
});

describe('useVideoPlayback without an element', () => {
  it('re-anchors from zero when audio or engine changes before it exists', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const item = movie();
    const { result } = renderHook(() => useVideoPlayback(item));
    await settle();

    act(() => result.current.setAudio(1));
    await settle();
    expect(result.current.audioIndex).toBe(1);
    expect(result.current.anchor).toBe(0);

    act(() => result.current.setEnginePref('shaka'));
    await settle();
    expect(result.current.enginePref).toBe('shaka');
    expect(result.current.anchor).toBe(0);
  });

  it('re-anchors from the stream base offset alone when the element is gone', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        headers: { get: (k: string) => (k === 'X-Hls-Start' ? '12' : null) },
      })),
    );
    const { result } = render();
    await settle();
    expect(result.current.baseSec).toBe(12);

    result.current.videoRef.current = null;
    act(() => result.current.setAudio(1));
    await settle();
    expect(result.current.anchor).toBe(12);

    act(() => result.current.setEnginePref('remux'));
    await settle();
    expect(result.current.anchor).toBe(12);
  });
});

describe('useVideoPlayback on Safari', () => {
  const SAFARI_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

  beforeEach(() => {
    vi.stubGlobal('navigator', { userAgent: SAFARI_UA });
  });

  it('builds the master against the Safari codec set and keeps it on native HLS', async () => {
    const item = movie();
    const { result } = render(item);
    await settle();
    act(() => result.current.setEnginePref('remux'));
    await settle();

    expect(H.masterNeedsAac).toHaveBeenCalledWith(item, H.safariCaps);
    expect(lastAttach().useNativeHls).toBe(true);
    expect(lastAttach().useShaka).toBe(false);
  });

  it('counts its native HLS master as a source the element fetches itself', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };

    const { result } = render();
    await settle();

    expect(result.current.nativeSource).toBe(true);
  });

  it('counts a Shaka master as no source the element fetches itself', async () => {
    const { result } = render();
    await settle();

    act(() => result.current.setEnginePref('shaka'));
    await settle();

    expect(result.current.nativeSource).toBe(false);
  });

  it('hands the master to Shaka when the user asks for it outright', async () => {
    const { result } = render();
    await settle();
    act(() => result.current.setEnginePref('shaka'));
    await settle();
    expect(lastAttach().useNativeHls).toBe(false);
    expect(lastAttach().useShaka).toBe(true);
  });
});

describe('useVideoPlayback stall recovery', () => {
  it('re-anchors where the engine gave up, at the position the picture froze at', async () => {
    const { result, v } = await attached();
    expect(result.current.anchor).toBe(30);
    v.currentTime = 42;

    act(() => lastAttach().onGiveUp());
    await settle();

    expect(result.current.anchor).toBe(42);
  });

  it('carries a viewer pause across the rebind a re-anchor causes', async () => {
    const { v } = await attached();
    act(() => lastBind()?.setters.setPlaying(false));
    v.currentTime = 42;

    act(() => lastAttach().onGiveUp());
    await settle();

    expect(boundAutoplay()).toBe(false);
  });

  it('re-anchors at the anchor itself when the element is already gone', async () => {
    const { result } = await attached();
    result.current.videoRef.current = null;

    act(() => lastAttach().onGiveUp());
    await settle();

    expect(result.current.anchor).toBe(0);
  });

  it('arms the watch once the element is ready and the source resolved', async () => {
    const { result } = await attached();

    act(() => lastBind()?.setters.setReady(true));
    await settle();

    expect(result.current.ready).toBe(true);
    expect(result.current.waiting).toBe(false);
  });

  it('lets a film the viewer had running start itself again', async () => {
    const { v } = await attached();
    act(() => lastBind()?.setters.setPlaying(false));
    act(() => lastBind()?.setters.setPlaying(true));
    v.currentTime = 42;

    act(() => lastAttach().onGiveUp());
    await settle();

    expect(boundAutoplay()).toBe(true);
  });
});
