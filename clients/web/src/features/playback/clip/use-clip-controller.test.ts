// @vitest-environment jsdom
import { type FakeVideo, fakeVideo } from '@kromatv/core/test';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const H = vi.hoisted((): { frame: { current: HTMLDivElement | null } } => ({
  frame: { current: null },
}));

vi.mock('@kromatv/ui', () => ({ useT: () => (key: string) => key }));
vi.mock('#web/features/playback/fullscreen-frame.component', () => ({
  useFullscreenFrame: () => H.frame,
}));

const { useClipController } = await import('#web/features/playback/clip/use-clip-controller.hook');

function clip(init: Record<string, unknown> = {}) {
  const video = fakeVideo({ videoWidth: 0, videoHeight: 0, ...init });
  const initialProps: { src: string | null } = { src: null };
  const view = renderHook(({ src }) => useClipController(src), { initialProps });
  view.result.current.videoRef.current = video.el;
  view.rerender({ src: 'clip.mp4' });
  return { ...view, video, controller: () => view.result.current.controller };
}

function fire(video: FakeVideo, type: string, state: Record<string, unknown> = {}) {
  act(() => {
    for (const [key, value] of Object.entries(state)) {
      video.set(key, value);
    }
    video.fire(type);
  });
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const setDocument = (key: string, value: unknown) =>
  Object.defineProperty(document, key, { value, configurable: true, writable: true });

beforeEach(() => {
  H.frame.current = null;
});
afterEach(() => {
  cleanup();
  setDocument('fullscreenElement', null);
  setDocument('pictureInPictureEnabled', false);
  setDocument('pictureInPictureElement', null);
});

describe('useClipController before the clip', () => {
  it('holds the chrome in its loading state while there is nothing to play', () => {
    const { result } = renderHook(() => useClipController(null));

    expect(result.current.controller).toMatchObject({
      waiting: true,
      waitReason: 'loading',
      ready: false,
      playing: false,
      error: null,
    });
  });

  it('leaves every control without effect while there is no element', () => {
    const { result } = renderHook(() => useClipController('clip.mp4'));
    const { controller } = result.current;

    act(() => {
      controller.togglePlay();
      controller.seekTo(10);
      controller.skip(10);
      controller.setVolume?.(0.5);
      controller.toggleMute?.();
      controller.setRate?.(2);
      controller.togglePip();
      controller.toggleFullscreen();
    });

    expect(result.current.controller).toMatchObject({ cur: 0, volume: 1, muted: false, rate: 1 });
    expect(controller.getStats()).toEqual({});
  });
});

describe('useClipController following the element', () => {
  it('starts the clip by itself, once', () => {
    const { video, controller } = clip();

    fire(video, 'canplay');
    fire(video, 'canplay', { paused: true });

    expect(video.playCalls()).toBe(1);
    expect(controller()).toMatchObject({ ready: true, waiting: false, waitReason: 'buffering' });
  });

  it('shows a clip the browser would not start as paused', async () => {
    const { video, controller } = clip({ play: () => Promise.reject(new Error('blocked')) });

    fire(video, 'playing');
    fire(video, 'canplay');
    await settle();

    expect(controller().playing).toBe(false);
  });

  it('reads the clock, the length and the buffer', () => {
    const { video, controller } = clip();
    video.setBuffered([[0, 30]]);

    fire(video, 'timeupdate', { currentTime: 12 });
    fire(video, 'durationchange', { duration: 90 });
    fire(video, 'progress');

    expect(controller()).toMatchObject({ cur: 12, dur: 90, bufEnd: 30 });
  });

  it('has no length while the element does not know it', () => {
    const { video, controller } = clip();

    fire(video, 'durationchange', { duration: Number.POSITIVE_INFINITY });

    expect(controller().dur).toBe(0);
  });

  it('follows playing, waiting, seeking and pausing', () => {
    const { video, controller } = clip();

    fire(video, 'playing');
    expect(controller()).toMatchObject({ playing: true, waiting: false });

    fire(video, 'waiting');
    expect(controller().waiting).toBe(true);

    fire(video, 'seeked', { currentTime: 40 });
    expect(controller()).toMatchObject({ waiting: false, cur: 40 });

    fire(video, 'pause');
    expect(controller().playing).toBe(false);
  });

  it('follows the sound and the speed the browser changes on its own', () => {
    const { video, controller } = clip();

    fire(video, 'volumechange', { volume: 0.4, muted: true });
    fire(video, 'ratechange', { playbackRate: 1.5 });

    expect(controller()).toMatchObject({ volume: 0.4, muted: true, rate: 1.5 });
  });

  it('knows the shape of the picture once there is one', () => {
    const { video, controller } = clip();

    fire(video, 'loadedmetadata');
    expect(controller().aspect).toBeUndefined();
    expect(controller().getStats()).toEqual({});

    fire(video, 'loadedmetadata', { videoWidth: 1920, videoHeight: 800 });
    expect(controller().aspect).toBe(2.4);
    expect(controller().getStats()).toEqual({ resolution: '1920×800' });
  });

  it('says it cannot play a clip the element refuses', () => {
    const { video, controller } = clip();

    fire(video, 'error');

    expect(controller()).toMatchObject({
      waiting: false,
      error: 'player.cantPlay',
      errorHint: 'player.cantPlayHint',
    });
  });

  it('counts each time the clip ends', () => {
    const { video, controller } = clip();

    fire(video, 'ended');
    fire(video, 'ended');

    expect(controller().endedNonce).toBe(2);
  });

  it('stops listening once the player closes', () => {
    const { video, unmount } = clip();

    unmount();

    expect(video.listenerCount('timeupdate')).toBe(0);
    expect(video.listenerCount('enterpictureinpicture')).toBe(0);
  });
});

describe('useClipController driving the element', () => {
  it('plays a paused clip and pauses a playing one', () => {
    const { video, controller } = clip();

    controller().togglePlay();
    expect(video.get('paused')).toBe(false);

    controller().togglePlay();
    expect(video.get('paused')).toBe(true);
  });

  it('puts up with a browser that refuses to play', async () => {
    const { controller } = clip({ play: () => Promise.reject(new Error('blocked')) });

    controller().togglePlay();
    await settle();

    expect(controller().error).toBeNull();
  });

  it('keeps a seek inside the clip', () => {
    const { video, controller } = clip({ duration: 90, currentTime: 80 });

    controller().skip(30);
    expect(video.get('currentTime')).toBe(90);

    controller().seekTo(-5);
    expect(video.get('currentTime')).toBe(0);
  });

  it('takes a seek as asked while the length is unknown', () => {
    const { video, controller } = clip();

    controller().seekTo(500);

    expect(video.get('currentTime')).toBe(500);
  });

  it('previews a scrub and seeks once it is let go', () => {
    const { video, controller } = clip({ duration: 90 });

    act(() => controller().scrubPreview(55));
    expect(controller().seekPreview).toBe(55);
    expect(video.get('currentTime')).toBe(0);

    act(() => controller().scrubCommit());
    act(() => controller().scrubCommit());
    expect(controller().seekPreview).toBeNull();
    expect(video.get('currentTime')).toBe(55);
  });

  it('unmutes a clip whose volume goes up, and leaves a silent one muted', () => {
    const { video, controller } = clip({ muted: true });

    controller().setVolume?.(0);
    expect(video.get('muted')).toBe(true);

    controller().setVolume?.(3);
    expect(video.get('volume')).toBe(1);
    expect(video.get('muted')).toBe(false);
  });

  it('mutes and changes the speed', () => {
    const { video, controller } = clip();

    controller().toggleMute?.();
    controller().setRate?.(1.5);

    expect(video.get('muted')).toBe(true);
    expect(video.get('playbackRate')).toBe(1.5);
  });

  it('has one sound, one picture and no subtitles to choose from', () => {
    const { controller } = clip();

    act(() => {
      controller().setAudio(1);
      controller().setSubtitle(1);
      controller().setQuality?.('auto');
      controller().setAudioFilter?.('night');
    });

    expect(controller()).toMatchObject({
      audioTracks: [],
      subtitles: [],
      subtitleIndex: null,
      qualityId: 'auto',
      audioFilter: 'off',
    });
  });
});

describe('useClipController windows', () => {
  it('takes the frame in and out of fullscreen', async () => {
    const { controller } = clip();
    const requestFullscreen = vi.fn(() => Promise.reject(new Error('gesture')));
    const exitFullscreen = vi.fn(() => Promise.reject(new Error('gesture')));
    H.frame.current = Object.assign(document.createElement('div'), { requestFullscreen });
    setDocument('exitFullscreen', exitFullscreen);

    controller().toggleFullscreen();
    act(() => {
      setDocument('fullscreenElement', document.body);
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(controller().fullscreen).toBe(true);
    controller().toggleFullscreen();
    await settle();

    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(exitFullscreen).toHaveBeenCalledOnce();
  });

  it('opens and closes the floating window', async () => {
    const requestPictureInPicture = vi.fn(() => Promise.reject(new Error('gesture')));
    const exitPictureInPicture = vi.fn(() => Promise.reject(new Error('gesture')));
    const { video, controller } = clip({ requestPictureInPicture });
    setDocument('exitPictureInPicture', exitPictureInPicture);
    controller().togglePip();
    expect(requestPictureInPicture).not.toHaveBeenCalled();

    setDocument('pictureInPictureEnabled', true);
    controller().togglePip();
    fire(video, 'enterpictureinpicture');
    expect(controller().pipActive).toBe(true);

    setDocument('pictureInPictureElement', video.el);
    controller().togglePip();
    fire(video, 'leavepictureinpicture');
    await settle();

    expect(controller().pipActive).toBe(false);
    expect(requestPictureInPicture).toHaveBeenCalledOnce();
    expect(exitPictureInPicture).toHaveBeenCalledOnce();
  });
});
