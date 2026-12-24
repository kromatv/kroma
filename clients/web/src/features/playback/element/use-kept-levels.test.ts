// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useKeptLevels } from '#web/features/playback/element/use-kept-levels.hook';

const newVideo = (levels: Partial<HTMLVideoElement> = {}) =>
  Object.assign(document.createElement('video'), levels);

const levelsOf = ({ volume, muted, playbackRate, defaultPlaybackRate }: HTMLVideoElement) => ({
  volume,
  muted,
  playbackRate,
  defaultPlaybackRate,
});

function mount(first: HTMLVideoElement | null) {
  const videoRef = { current: first };
  const { rerender } = renderHook(({ mounted }) => useKeptLevels(videoRef, mounted), {
    initialProps: { mounted: 'one' },
  });
  return (v: HTMLVideoElement | null, mounted: string) => {
    videoRef.current = v;
    rerender({ mounted });
  };
}

afterEach(cleanup);

describe('useKeptLevels', () => {
  it('gives a new element the volume, the mute and the speed of the one before', () => {
    const next = newVideo();
    const replace = mount(
      newVideo({ volume: 0.3, muted: true, defaultPlaybackRate: 1.5, playbackRate: 1.5 }),
    );

    replace(next, 'two');

    expect(levelsOf(next)).toEqual({
      volume: 0.3,
      muted: true,
      playbackRate: 1.5,
      defaultPlaybackRate: 1.5,
    });
  });

  it('leaves out a speed nobody chose, such as a room catching up', () => {
    const next = newVideo();
    const replace = mount(newVideo({ playbackRate: 1.05 }));

    replace(next, 'two');

    expect(next.playbackRate).toBe(1);
  });

  it('leaves the element alone when it is the same one', () => {
    const video = newVideo({ playbackRate: 1.05 });
    const replace = mount(video);

    replace(video, 'two');

    expect(video.playbackRate).toBe(1.05);
  });

  it('leaves the first element as the browser made it', () => {
    const first = newVideo({ volume: 0.4 });

    mount(first);

    expect(levelsOf(first)).toEqual({
      volume: 0.4,
      muted: false,
      playbackRate: 1,
      defaultPlaybackRate: 1,
    });
  });

  it('remembers the levels while no element is on screen', () => {
    const next = newVideo();
    const replace = mount(newVideo({ volume: 0.3 }));

    replace(null, 'two');
    replace(next, 'three');

    expect(next.volume).toBe(0.3);
  });
});
