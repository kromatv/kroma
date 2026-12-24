// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ClipBackend } from '#tv/features/playback/player/clip-backend';
import {
  CLIP_LENGTH_SEC,
  FakeClip,
  fakeClipBackend,
} from '#tv/features/playback/player/clip-backend.fixture';
import { useClipPlayback } from '#tv/features/playback/player/use-clip-playback.hook';

const TRAILER = 'http://kroma.test/api/trailers/movie/1061474/qu5n7RALVpE/stream?t=tk';

function play(url: string | null = TRAILER) {
  const { backend, built } = fakeClipBackend();
  const hook = renderHook(({ src }) => useClipPlayback(backend, src), {
    initialProps: { src: url },
  });
  const hear = (tell: (listeners: FakeClip['listeners']) => void) =>
    act(() => built.slice(-1).forEach(({ listeners }) => tell(listeners)));
  return { ...hook, built, hear, state: () => hook.result.current };
}

afterEach(cleanup);

describe('a clip that plays', () => {
  it('waits at the start until its engine says more', () => {
    const { state } = play();

    expect(state()).toMatchObject({
      cur: 0,
      dur: 0,
      bufEnd: 0,
      playing: false,
      waiting: true,
      ready: false,
      failed: false,
      aspect: undefined,
      endedNonce: 0,
      surfaceNonce: 0,
    });
  });

  it('follows the playhead, the length and how far ahead the engine holds', () => {
    const { hear, state } = play();

    hear((on) => {
      on.onTime(12);
      on.onDuration(150);
      on.onBuffered(40);
    });

    expect(state()).toMatchObject({ cur: 12, dur: 150, bufEnd: 40 });
  });

  it('keeps the length it knows when the engine has none to give', () => {
    const { hear, state } = play();
    hear((on) => on.onDuration(150));

    hear((on) => on.onDuration(0));

    expect(state().dur).toBe(150);
  });

  it('holds nothing ahead when the engine cannot tell', () => {
    const { hear, state } = play();
    hear((on) => on.onBuffered(40));

    hear((on) => on.onBuffered(null));

    expect(state().bufEnd).toBe(0);
  });

  it('stops waiting once it plays, and says when it is paused', () => {
    const { hear, state } = play();

    hear((on) => on.onPlay());
    expect(state()).toMatchObject({ playing: true, waiting: false });
    hear((on) => on.onPause());

    expect(state().playing).toBe(false);
  });

  it('waits while the engine is short of data, and no longer once it has some', () => {
    const { hear, state } = play();
    hear((on) => on.onPlay());

    hear((on) => on.onWaiting());
    expect(state()).toMatchObject({ playing: true, waiting: true });
    hear((on) => on.onPlaying());

    expect(state().waiting).toBe(false);
  });

  it.each([
    [2.4, 2.4],
    [0, undefined],
    [-1, undefined],
    [Number.POSITIVE_INFINITY, undefined],
    [Number.NaN, undefined],
  ])('draws a picture of ratio %d at %s', (told, aspect) => {
    const { hear, state } = play();

    hear((on) => on.onAspect?.(told));

    expect(state().aspect).toBe(aspect);
  });

  it('counts each surface its engine replaces', () => {
    const { hear, state } = play();

    hear((on) => on.onSurfaceChange?.());
    hear((on) => on.onSurfaceChange?.());

    expect(state().surfaceNonce).toBe(2);
  });

  it('plays again, or pauses, as the viewer toggles it', () => {
    const { built, state } = play();

    act(() => state().togglePlay());
    expect(built[0]?.playing).toBe(true);
    act(() => state().togglePlay());

    expect(built[0]?.playing).toBe(false);
  });

  it('never seeks before the start', () => {
    const { built, state } = play();

    act(() => state().seekTo(-5));

    expect(built[0]?.at).toBe(0);
    expect(state().cur).toBe(0);
  });

  it('seeks where it is told while the length is unknown', () => {
    const { built, state } = play();
    built.forEach((engine) => Object.assign(engine, { duration: () => 0 }));

    act(() => state().seekTo(CLIP_LENGTH_SEC + 30));

    expect(built[0]?.at).toBe(CLIP_LENGTH_SEC + 30);
  });

  it('opens the next clip on an engine of its own and starts it too', () => {
    const { built, hear, rerender, state } = play();
    hear((on) => on.onReady());

    rerender({ src: `${TRAILER}&next` });
    hear((on) => on.onReady());

    expect(built.map((engine) => engine.destroyed)).toEqual([true, false]);
    expect(built[1]?.playing).toBe(true);
    expect(state().engineRef.current).toBe(built[1]);
  });
});

describe('a clip with no engine', () => {
  it('ignores a toggle and a seek', () => {
    const { state } = play(null);

    act(() => {
      state().togglePlay();
      state().seekTo(30);
    });

    expect(state()).toMatchObject({ cur: 0, playing: false, waiting: true });
  });

  it('asks its backend again once the page has mounted a video element', () => {
    const { backend } = fakeClipBackend();
    const page: ClipBackend<FakeClip> = {
      ...backend,
      createClipEngine: ({ url, video, listeners }) =>
        video ? new FakeClip(url, listeners) : null,
    };
    const { result } = renderHook(() => useClipPlayback(page, TRAILER));
    expect(result.current.engineRef.current).toBeNull();

    act(() => result.current.attachVideo(document.createElement('video')));

    expect(result.current.engineRef.current?.url).toBe(TRAILER);
  });
});
