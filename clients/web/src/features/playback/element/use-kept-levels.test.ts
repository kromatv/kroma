// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const kept = new Map<string, string>();
const getItem = vi.fn<(key: string) => string | null>();
const setItem = vi.fn<(key: string, value: string) => void>();

function setLevels(video: HTMLVideoElement, levels: Partial<HTMLVideoElement>) {
  Object.assign(video, levels);
  video.dispatchEvent(new Event('volumechange'));
}

beforeEach(() => {
  kept.clear();
  getItem.mockReset().mockImplementation((key) => kept.get(key) ?? null);
  setItem.mockReset().mockImplementation((key, value) => {
    kept.set(key, value);
  });
  vi.stubGlobal('localStorage', { getItem, setItem });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

  it('starts the next film at the volume and the mute of the one before', () => {
    const film = newVideo();
    const next = newVideo();
    mount(film);
    setLevels(film, { volume: 0.3, muted: true, playbackRate: 2 });
    cleanup();

    mount(next);

    expect(levelsOf(next)).toEqual({
      volume: 0.3,
      muted: true,
      playbackRate: 1,
      defaultPlaybackRate: 1,
    });
  });

  it('no longer listens to an element that left the screen', () => {
    const film = newVideo();
    mount(film);
    cleanup();

    setLevels(film, { volume: 0.3 });

    expect(setItem).not.toHaveBeenCalled();
  });

  it.each([
    'not json',
    '{"volume":2,"muted":false}',
    '{"volume":-1,"muted":false}',
    '{"volume":0.5}',
  ])('starts at full volume when %s is stored', (stored) => {
    getItem.mockReturnValue(stored);
    const film = newVideo();

    mount(film);

    expect(levelsOf(film)).toMatchObject({ volume: 1, muted: false });
  });

  it('still plays where the browser refuses to store anything', () => {
    setItem.mockImplementation(() => {
      throw new Error('denied');
    });
    const film = newVideo();
    mount(film);

    setLevels(film, { volume: 0.3 });

    expect(film.volume).toBe(0.3);
  });
});
