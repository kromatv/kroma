// @vitest-environment jsdom
import { fakeVideo } from '@kromatv/core/test';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  useVideoTransport,
  type VideoTransportOptions,
} from '#web/features/playback/use-video-transport.hook';

function transport(over: Partial<VideoTransportOptions> = {}, init: Record<string, unknown> = {}) {
  const video = fakeVideo(init);
  const setAnchor = vi.fn();
  const opts: VideoTransportOptions = {
    videoRef: { current: video.el },
    frame: null,
    barRef: { current: null },
    decisionKind: 'web-mse',
    baseSec: 0,
    anchor: 0,
    knownDurationMs: 100_000,
    dur: 100,
    setAnchor,
    ...over,
  };
  const { result } = renderHook(() => useVideoTransport(opts));
  return { video, setAnchor, controls: result.current };
}

describe('useVideoTransport', () => {
  it('plays the element', () => {
    const { video, controls } = transport();

    controls.play();

    expect(video.playCalls()).toBe(1);
    expect(video.get('paused')).toBe(false);
  });

  it('handles a refusal to play', () => {
    const refused = Promise.reject(new DOMException('not allowed', 'NotAllowedError'));
    const caught = vi.spyOn(refused, 'catch');
    const { controls } = transport({}, { play: () => refused });

    controls.play();

    expect(caught).toHaveBeenCalledWith(expect.any(Function));
  });

  it('pauses the element', () => {
    const { video, controls } = transport({}, { paused: false });

    controls.pause();

    expect(video.get('paused')).toBe(true);
  });

  it('does nothing without an element', () => {
    const { controls } = transport({ videoRef: { current: null } });

    controls.play();
    controls.pause();

    expect(controls.seekTo(30)).toBe('none');
  });

  it('moves a file played as it is in place', () => {
    const { video, setAnchor, controls } = transport({ decisionKind: 'direct' });

    const route = controls.seekTo(42);

    expect(route).toBe('inPlace');
    expect(video.get('currentTime')).toBe(42);
    expect(setAnchor).not.toHaveBeenCalled();
  });

  it('moves a stream in place inside what it has produced', () => {
    const { video, setAnchor, controls } = transport({ baseSec: 20, anchor: 20 });
    video.setBuffered([[0, 30]]);

    const route = controls.seekTo(35);

    expect(route).toBe('inPlace');
    expect(video.get('currentTime')).toBe(15);
    expect(setAnchor).not.toHaveBeenCalled();
  });

  it('moves a stream in place within its first second', () => {
    const { video, controls } = transport({ baseSec: 20, anchor: 20 });
    video.setBuffered([[0, 30]]);

    controls.seekTo(20.5);

    expect(video.get('currentTime')).toBe(0.5);
  });

  it('opens a stream again at a target outside what it has produced', () => {
    const { setAnchor, controls } = transport({ baseSec: 20, anchor: 20 });

    const route = controls.seekTo(80);

    expect(route).toBe('reanchor');
    expect(setAnchor).toHaveBeenCalledWith(80);
  });

  it('reads a stream asked for again at its own anchor as moved in place', () => {
    const { controls } = transport({ baseSec: 20, anchor: 80 });

    expect(controls.seekTo(80)).toBe('inPlace');
  });

  it('opens a stream again a second short of the end at the latest', () => {
    const { setAnchor, controls } = transport();

    const route = controls.seekTo(500);

    expect(route).toBe('reanchor');
    expect(setAnchor).toHaveBeenCalledWith(99);
  });
});
