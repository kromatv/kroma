// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  attachMediaSource,
  renderPlayback,
} from '#web/features/playback/controller/mocked-video-playback.fixture';
import {
  fakeVideo,
  H,
  installHarness,
  movie,
  settle,
} from '#web/features/playback/controller/use-video-playback.fixture';

installHarness();

const unsettled = (): void => undefined;

describe('useVideoPlayback seeking (HLS remux)', () => {
  it('native-seeks inside the buffered range, otherwise re-anchors', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = renderPlayback();
    await settle(); // let the base-offset fetch resolve
    // Buffered [0,100]: a target inside it is an in-place native seek.
    result.current.videoRef.current = fakeVideo({
      buffered: { length: 1, start: () => 0, end: () => 100 },
    }) as unknown as HTMLVideoElement;
    act(() => {
      result.current.seekTo(50);
    });
    expect(result.current.videoRef.current?.currentTime).toBe(50);
    expect(result.current.anchor).toBe(0);

    result.current.videoRef.current = fakeVideo({
      buffered: { length: 1, start: () => 0, end: () => 10 },
    }) as unknown as HTMLVideoElement;
    act(() => {
      result.current.seekTo(80);
    });
    await settle();
    expect(result.current.anchor).toBe(80);
  });

  it('maps an absolute target onto the stream base, not the requested anchor', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ headers: { get: (k: string) => (k === 'X-Hls-Start' ? '12' : null) } })),
    );

    const { result } = renderPlayback();
    await settle();
    result.current.videoRef.current = fakeVideo({
      buffered: { length: 1, start: () => 0, end: () => 100 },
    }) as unknown as HTMLVideoElement;

    act(() => {
      result.current.seekTo(30);
    });

    expect(result.current.baseSec).toBe(12);
    expect(result.current.videoRef.current?.currentTime).toBe(18);
    expect(result.current.anchor).toBe(40);
  });

  it('switching audio re-anchors at the current position', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const { result } = renderPlayback();
    await settle();
    result.current.videoRef.current = fakeVideo({ currentTime: 42 }) as unknown as HTMLVideoElement;
    act(() => result.current.setAudio(1));
    await settle();
    expect(result.current.audioIndex).toBe(1);
    expect(result.current.anchor).toBe(42); // floor(baseSec 0 + 42)
  });
});

describe('useVideoPlayback on a lost address', () => {
  const RELAY = 'https://home.kroma.example';
  const DIRECT = 'https://81.2.69.160';

  it('mounts a new element where the film stood, even at its anchor', async () => {
    H.decision = { kind: 'direct' };
    H.route.useDirect(DIRECT);
    vi.stubGlobal('fetch', async (url: string) => {
      if (new URL(url).origin !== RELAY) {
        throw new TypeError('Failed to fetch');
      }
      return { ok: true, url, json: async () => ({ status: 'ok' }) };
    });
    const { result } = renderPlayback();
    await settle();
    const { mounted } = result.current;

    act(() => H.route.drop());
    await settle();

    expect(result.current.anchor).toBe(0);
    expect(result.current.mounted).not.toBe(mounted);
  });
});

describe('useVideoPlayback resume', () => {
  it('anchors at the stored position once it is past the 15s floor', async () => {
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    const { result } = renderPlayback();
    await settle();
    expect(result.current.anchor).toBe(40);
  });

  it('starts over below the floor and past the 95% credits mark', async () => {
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 10_000, durationMs: 100_000 });
    const early = renderPlayback();
    await settle();
    expect(early.result.current.anchor).toBe(0);
    early.unmount();

    H.itemProgress.mockResolvedValue({ positionMs: 99_000, durationMs: 100_000 });
    const late = renderPlayback();
    await settle();
    expect(late.result.current.anchor).toBe(0);
  });

  it('resumes a progress row whose duration nobody knows', async () => {
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: null });
    const { result } = renderPlayback(movie({ durationMs: undefined }));
    await settle();
    expect(result.current.dur).toBe(0);
    expect(result.current.anchor).toBe(40);
  });

  it('starts at zero when the progress lookup fails', async () => {
    H.user = { id: 'u1' };
    H.itemProgress.mockRejectedValue(new Error('offline'));
    const { result } = renderPlayback();
    await settle();
    expect(result.current.anchor).toBe(0);
  });

  it('ignores a progress reply that lands after unmount', async () => {
    H.user = { id: 'u1' };
    let resolveProgress: (p: unknown) => void = unsettled;
    H.itemProgress.mockReturnValue(
      new Promise((resolve) => {
        resolveProgress = resolve;
      }),
    );
    const view = renderPlayback();
    view.unmount();
    await act(async () => {
      resolveProgress({ positionMs: 60_000, durationMs: 100_000 });
      await new Promise<void>((r) => setTimeout(r, 0));
    });
    expect(view.result.current.anchor).toBe(0);
  });

  it('ignores a failed progress lookup that lands after unmount', async () => {
    H.user = { id: 'u1' };
    let rejectProgress: (e: unknown) => void = unsettled;
    H.itemProgress.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectProgress = reject;
      }),
    );
    const view = renderPlayback();
    view.unmount();
    await act(async () => {
      rejectProgress(new Error('offline'));
      await new Promise<void>((r) => setTimeout(r, 0));
    });
    expect(view.result.current.anchor).toBe(0);
  });
});

const answering = (answer: (url: string) => Response) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => answer(url)),
  );
const handedOver = () => vi.mocked(attachMediaSource).mock.lastCall?.[0].master;

describe('useVideoPlayback HLS master, once read', () => {
  it('is handed to the engine', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    answering((url) =>
      url.startsWith('beginning:') ? new Response(null, { status: 404 }) : new Response('#EXTM3U'),
    );

    renderPlayback();
    await settle();

    expect(handedOver()).toMatchObject({ text: '#EXTM3U' });
  });

  it('is left for the engine to ask for where the server could not write it', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    answering(() => Response.json({ error: 'busy' }, { status: 503 }));

    renderPlayback();
    await settle();

    expect(handedOver()).toBeNull();
  });

  it('is thrown away when another was asked for before it was read', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    const masters: ((text: string) => void)[] = [];
    const text = () => new Promise<string>((resolve) => masters.push(resolve));
    answering((url) => {
      const answer = new Response(null, { status: url.startsWith('beginning:') ? 404 : 200 });
      return Object.assign(answer, { text });
    });
    const { result } = renderPlayback();
    await settle();
    act(() => {
      result.current.seekTo(80);
    });
    await settle();

    masters[1]?.('#EXTM3U at 80');
    masters[0]?.('#EXTM3U at 0');
    await settle();

    expect(handedOver()).toMatchObject({ text: '#EXTM3U at 80' });
  });
});

describe('useVideoPlayback HLS master headers', () => {
  it("adopts the server's keyframe start and true duration", async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        headers: { get: (k: string) => (k === 'X-Hls-Start' ? '12' : '5400') },
      })),
    );
    const { result } = renderPlayback(movie({ durationMs: 0 }));
    await settle();
    expect(result.current.baseSec).toBe(12);
    expect(result.current.dur).toBe(5400);
  });

  it('keeps the requested anchor when the headers are unusable', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ headers: { get: () => 'not-a-number' } })),
    );
    const { result } = renderPlayback(movie({ durationMs: 0 }));
    await settle();
    expect(result.current.baseSec).toBe(40);
    expect(result.current.dur).toBe(0);
  });

  it('ignores master headers that land after unmount', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    let resolveMaster: (r: unknown) => void = unsettled;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((resolve) => {
            resolveMaster = resolve;
          }),
      ),
    );
    const view = renderPlayback();
    view.unmount();
    await act(async () => {
      resolveMaster({ headers: { get: () => '12' } });
      await new Promise<void>((r) => setTimeout(r, 0));
    });
    expect(view.result.current.baseSec).toBe(0);
  });

  it('ignores a failed master fetch that lands after unmount', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    let rejectMaster: (e: unknown) => void = unsettled;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((_resolve, reject) => {
            rejectMaster = reject;
          }),
      ),
    );
    const view = renderPlayback();
    view.unmount();
    await act(async () => {
      rejectMaster(new Error('master 500'));
      await new Promise<void>((r) => setTimeout(r, 0));
    });
    expect(view.result.current.baseSec).toBe(0);
  });

  it('keeps the requested anchor when the master fetch fails', async () => {
    H.decision = { kind: 'web-mse', aacMaster: false };
    H.user = { id: 'u1' };
    H.itemProgress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('master 500');
      }),
    );
    const { result } = renderPlayback();
    await settle();
    expect(result.current.baseSec).toBe(40);
  });
});
