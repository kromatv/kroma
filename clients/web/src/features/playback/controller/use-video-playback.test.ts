// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  renderPlayback,
  useVideoPlayback,
} from '#web/features/playback/controller/mocked-video-playback.fixture';
import {
  fakeVideo,
  H,
  installHarness,
  movie,
} from '#web/features/playback/controller/use-video-playback.fixture';

// Only the engine/capability surface is stubbed: the language matcher is the real
// one, and the transport/seek logic runs against a hand-rolled fake <video>.
vi.mock('#web/features/playback/fullscreen-frame.component', () => ({
  useFullscreenFrame: () => H.frame,
}));

installHarness();

describe('useVideoPlayback initial state', () => {
  it('derives duration from the item, picks the default audio track, and means to play', () => {
    const { result } = renderPlayback();
    expect(result.current.playing).toBe(true);
    expect(result.current.cur).toBe(0);
    expect(result.current.dur).toBe(100);
    expect(result.current.audioIndex).toBe(0);
  });
});

describe('useVideoPlayback transport', () => {
  it('togglePlay plays a paused element and pauses a playing one', () => {
    const { result, v } = renderPlayback();
    act(() => result.current.togglePlay());
    expect(v.play).toHaveBeenCalledTimes(1);
    v.paused = false;
    act(() => result.current.togglePlay());
    expect(v.pause).toHaveBeenCalledTimes(1);
  });

  it('setVol clamps to [0,1] and mutes at zero', () => {
    const { result, v } = renderPlayback();
    act(() => result.current.setVol(0.4));
    expect(v.volume).toBe(0.4);
    expect(v.muted).toBe(false);
    act(() => result.current.setVol(2));
    expect(v.volume).toBe(1);
    act(() => result.current.setVol(0));
    expect(v.volume).toBe(0);
    expect(v.muted).toBe(true);
  });

  it('toggleMute flips and applyRate sets the playback rate', () => {
    const { result, v } = renderPlayback();
    act(() => result.current.toggleMute());
    expect(v.muted).toBe(true);
    act(() => result.current.applyRate(1.5));
    expect(v.playbackRate).toBe(1.5);
    expect(v.defaultPlaybackRate).toBe(1.5);
  });
});

describe('useVideoPlayback seeking (direct play)', () => {
  it('seekTo sets an absolute currentTime clamped to [0, dur-1]', () => {
    const { result, v } = renderPlayback();
    act(() => {
      result.current.seekTo(50);
    });
    expect(v.currentTime).toBe(50);
    act(() => {
      result.current.seekTo(10_000);
    }); // clamps to dur-1
    expect(v.currentTime).toBe(99);
    act(() => {
      result.current.seekTo(-5);
    }); // floors at 0
    expect(v.currentTime).toBe(0);
  });

  it('skip works off the absolute position', () => {
    const { result, v } = renderPlayback();
    v.currentTime = 30;
    act(() => result.current.skip(10));
    expect(v.currentTime).toBe(40);
    act(() => result.current.skip(-25));
    expect(v.currentTime).toBe(15);
  });
});

const setDoc = (key: string, value: unknown) =>
  Object.defineProperty(document, key, { value, configurable: true });

describe('useVideoPlayback fullscreen', () => {
  afterEach(() => {
    setDoc('fullscreenElement', null);
    setDoc('fullscreenEnabled', false);
  });

  it('follows the document fullscreen state', () => {
    const { result } = renderPlayback();
    expect(result.current.fs).toBe(false);
    act(() => {
      setDoc('fullscreenElement', {});
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(result.current.fs).toBe(true);
  });

  it('starts in fullscreen when the item before it left the page there', () => {
    setDoc('fullscreenElement', {});

    const { result } = renderPlayback();

    expect(result.current.fs).toBe(true);
  });

  it('requests fullscreen of the frame, and exits when already in it', () => {
    const { result } = renderPlayback();
    act(() => result.current.toggleFullscreen());

    const requestFullscreen = vi.fn();
    H.frame.current = { requestFullscreen } as unknown as HTMLDivElement;
    setDoc('fullscreenEnabled', true);
    act(() => result.current.toggleFullscreen());
    expect(requestFullscreen).toHaveBeenCalledTimes(1);

    const exitFullscreen = vi.fn();
    setDoc('fullscreenElement', {});
    setDoc('exitFullscreen', exitFullscreen);
    act(() => result.current.toggleFullscreen());
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('falls back to the video element API where there is no element fullscreen', () => {
    const { result } = renderPlayback();
    H.frame.current = {} as unknown as HTMLDivElement;
    const webkitEnterFullscreen = vi.fn();
    result.current.videoRef.current = fakeVideo({
      webkitEnterFullscreen,
    }) as unknown as HTMLVideoElement;

    setDoc('fullscreenEnabled', true);
    act(() => result.current.toggleFullscreen());
    expect(webkitEnterFullscreen).toHaveBeenCalledTimes(1);

    setDoc('fullscreenEnabled', false);
    act(() => result.current.toggleFullscreen());
    expect(webkitEnterFullscreen).toHaveBeenCalledTimes(2);
  });

  it('does nothing when neither API is available', () => {
    const { result } = renderPlayback();
    H.frame.current = {} as unknown as HTMLDivElement;
    expect(() => act(() => result.current.toggleFullscreen())).not.toThrow();
  });
});

describe('useVideoPlayback without an element', () => {
  it('leaves every transport action a no-op', () => {
    const { result } = renderHook(() => useVideoPlayback(movie()));
    act(() => {
      result.current.togglePlay();
      result.current.seekTo(10);
      result.current.skip(5);
      result.current.setVol(0.5);
      result.current.toggleMute();
      result.current.applyRate(2);
    });
    expect(result.current.anchor).toBe(0);
    expect(result.current.getPosition()).toBe(0);
  });

  it('swallows a rejected play() and tolerates one that returns nothing', () => {
    const { result, v } = renderPlayback();
    v.play = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    act(() => result.current.togglePlay());
    expect(v.play).toHaveBeenCalledTimes(1);

    v.play = vi.fn(() => undefined as unknown as Promise<void>);
    expect(() => act(() => result.current.togglePlay())).not.toThrow();
  });
});
