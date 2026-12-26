// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FADE_IN_MS, FADE_OUT_MS, TARGET_VOLUME } from '#ui/lib/theme-audio';
import { memoryStorage } from '#ui/map-store.fixture';
import { useThemeAudio } from './theme-audio.hook';

interface FakeAudio {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  paused: boolean;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}

let created: FakeAudio[] = [];

/** A function: `new` on one that returns an object gives that object. */
function stubAudio(playImpl: () => unknown = () => Promise.resolve()) {
  vi.stubGlobal('Audio', function AudioStub(src: string) {
    const a: FakeAudio = {
      src,
      loop: false,
      preload: '',
      volume: 1,
      paused: true,
      play: vi.fn(() => {
        a.paused = false;
        return playImpl();
      }),
      pause: vi.fn(() => {
        a.paused = true;
      }),
    };
    created.push(a);
    return a;
  });
}

function audioAt(i = 0): FakeAudio {
  const a = created[i];
  if (!a) {
    throw new Error(`no Audio element was created at index ${i}`);
  }
  return a;
}

const MUTE_KEY = 'kroma.theme.muted';

beforeEach(() => {
  created = [];
  // `waitFor` polls on timers that plain fake ones freeze.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('useThemeAudio', () => {
  it('reports inactive and builds nothing without a theme', () => {
    memoryStorage();
    stubAudio();
    const { result } = renderHook(() => useThemeAudio(null));
    expect(result.current.active).toBe(false);
    expect(created).toHaveLength(0);
  });

  it.each([
    ['says when it plays', () => Promise.resolve()],
    ['is an old one and says nothing', () => undefined],
  ])('loops the theme quietly, fading in, on an engine that %s', async (_engine, play) => {
    memoryStorage();
    stubAudio(play);
    const { result } = renderHook(() => useThemeAudio('http://x/theme.mp3'));
    expect(result.current.active).toBe(true);

    const a = audioAt();
    expect(a.src).toBe('http://x/theme.mp3');
    expect(a.loop).toBe(true);
    expect(a.volume).toBe(0);
    expect(a.play).toHaveBeenCalled();

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS);
    });
    expect(a.volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('leaves the next theme to its fade when the one before starts late', async () => {
    memoryStorage();
    const starts: (() => void)[] = [];
    stubAudio(() => new Promise<void>((resolve) => starts.push(resolve)));
    const { rerender } = renderHook(({ url }) => useThemeAudio(url), {
      initialProps: { url: 'http://x/first.mp3' },
    });
    rerender({ url: 'http://x/next.mp3' });

    starts[1]?.();
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS / 2);
    });
    starts[0]?.();
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS / 2);
    });

    expect(audioAt(1).volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('stays silent when the device is already muted', async () => {
    memoryStorage({ [MUTE_KEY]: '1' });
    stubAudio();
    const { result } = renderHook(() => useThemeAudio('http://x/theme.mp3'));

    expect(result.current.muted).toBe(true);
    expect(audioAt().play).not.toHaveBeenCalled();
  });

  it('survives a browser that refuses to autoplay', async () => {
    memoryStorage();
    stubAudio(() => Promise.reject(new Error('NotAllowedError')));
    renderHook(() => useThemeAudio('http://x/theme.mp3'));

    // Every browser blocks autoplay with sound.
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS);
    });
    expect(audioAt().play).toHaveBeenCalled();
  });

  it('retries on the first gesture when autoplay was blocked', async () => {
    memoryStorage();
    stubAudio();
    renderHook(() => useThemeAudio('http://x/theme.mp3'));
    const a = audioAt();

    a.paused = true;
    a.play.mockClear();
    await act(async () => {
      document.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    expect(a.play).toHaveBeenCalled();
  });

  it('does not restart a theme that is already playing when a gesture arrives', async () => {
    memoryStorage();
    stubAudio();
    renderHook(() => useThemeAudio('http://x/theme.mp3'));
    const a = audioAt();
    a.play.mockClear();

    await act(async () => {
      document.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    expect(a.play).not.toHaveBeenCalled();
  });

  it('persists the mute choice so it survives the trip to another page', async () => {
    const store = memoryStorage();
    stubAudio();
    const { result } = renderHook(() => useThemeAudio('http://x/theme.mp3'));

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS);
    });

    await act(async () => {
      result.current.toggle();
    });
    expect(result.current.muted).toBe(true);
    expect(store.get(MUTE_KEY)).toBe('1');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(audioAt().volume).toBe(0);
    expect(audioAt().pause).toHaveBeenCalled();
  });

  it('unmuting plays again and fades back to the quiet level', async () => {
    const store = memoryStorage({ [MUTE_KEY]: '1' });
    stubAudio();
    const { result } = renderHook(() => useThemeAudio('http://x/theme.mp3'));
    const a = audioAt();
    a.play.mockClear();

    await act(async () => {
      result.current.toggle();
    });
    expect(result.current.muted).toBe(false);
    expect(store.get(MUTE_KEY)).toBe('0');
    expect(a.play).toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(a.volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('fades out AND pauses on unmount, so the theme cannot outlive the page', async () => {
    memoryStorage();
    stubAudio();
    const { unmount } = renderHook(() => useThemeAudio('http://x/theme.mp3'));
    const a = audioAt();

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(FADE_IN_MS);
    });
    unmount();

    await act(async () => {
      vi.advanceTimersByTime(FADE_OUT_MS);
    });
    expect(a.volume).toBe(0);
    expect(a.pause).toHaveBeenCalled();
  });

  it('a theme change stops the previous element even mid fade-in', async () => {
    memoryStorage();
    stubAudio();
    const { rerender } = renderHook(({ url }) => useThemeAudio(url), {
      initialProps: { url: 'http://x/one.mp3' },
    });
    const first = audioAt(0);

    await act(async () => {
      vi.advanceTimersByTime(FADE_IN_MS / 3);
      rerender({ url: 'http://x/two.mp3' });
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(FADE_OUT_MS + FADE_IN_MS);
    });

    expect(created).toHaveLength(2);
    expect(first.pause).toHaveBeenCalled();
    expect(first.volume).toBe(0);
    expect(audioAt(1).src).toBe('http://x/two.mp3');
  });
});
