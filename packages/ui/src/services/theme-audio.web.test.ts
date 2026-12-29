// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FADE_IN_MS, FADE_OUT_MS, TARGET_VOLUME } from '#ui/lib/theme-audio';
import { speak } from '#ui/lib/clip/clip-voice';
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

const after = (ms: number) =>
  act(async () => {
    await Promise.resolve();
    vi.advanceTimersByTime(ms);
  });

const THEME = 'http://x/theme.mp3';
const MUTE_KEY = 'kroma.theme.muted';

beforeEach(() => {
  created = [];
  memoryStorage();
  stubAudio();
  // `waitFor` polls on timers that plain fake ones freeze.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('useThemeAudio', () => {
  it('reports inactive and builds nothing without a theme', () => {
    const { result } = renderHook(() => useThemeAudio(null));
    expect(result.current.active).toBe(false);
    expect(created).toHaveLength(0);
  });

  it.each([
    ['says when it plays', () => Promise.resolve()],
    ['is an old one and says nothing', () => undefined],
  ])('loops the theme quietly, fading in, on an engine that %s', async (_engine, play) => {
    stubAudio(play);
    const { result } = renderHook(() => useThemeAudio(THEME));
    expect(result.current.active).toBe(true);

    const a = audioAt();
    expect(a.src).toBe(THEME);
    expect(a.loop).toBe(true);
    expect(a.volume).toBe(0);
    expect(a.play).toHaveBeenCalled();

    await after(FADE_IN_MS);
    expect(a.volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('leaves the next theme to its fade when the one before starts late', async () => {
    const starts: (() => void)[] = [];
    stubAudio(() => new Promise<void>((resolve) => starts.push(resolve)));
    const { rerender } = renderHook(({ url }) => useThemeAudio(url), {
      initialProps: { url: 'http://x/first.mp3' },
    });
    rerender({ url: 'http://x/next.mp3' });

    starts[1]?.();
    await after(FADE_IN_MS / 2);
    starts[0]?.();
    await after(FADE_IN_MS / 2);

    expect(audioAt(1).volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('stays silent when the device is already muted', () => {
    memoryStorage({ [MUTE_KEY]: '1' });
    const { result } = renderHook(() => useThemeAudio(THEME));

    expect(result.current.muted).toBe(true);
    expect(audioAt().play).not.toHaveBeenCalled();
  });

  it('survives a browser that refuses to autoplay', async () => {
    stubAudio(() => Promise.reject(new Error('NotAllowedError')));
    renderHook(() => useThemeAudio(THEME));

    // Every browser blocks autoplay with sound.
    await after(FADE_IN_MS);
    expect(audioAt().play).toHaveBeenCalled();
  });

  it('retries on the first gesture when autoplay was blocked', () => {
    renderHook(() => useThemeAudio(THEME));
    const a = audioAt();

    a.paused = true;
    a.play.mockClear();
    document.dispatchEvent(new Event('pointerdown'));
    expect(a.play).toHaveBeenCalled();
  });

  it('does not restart a theme that is already playing when a gesture arrives', () => {
    renderHook(() => useThemeAudio(THEME));
    const a = audioAt();
    a.play.mockClear();

    document.dispatchEvent(new Event('pointerdown'));
    expect(a.play).not.toHaveBeenCalled();
  });

  it('persists the mute choice so it survives the trip to another page', async () => {
    const store = memoryStorage();
    const { result } = renderHook(() => useThemeAudio(THEME));

    await after(FADE_IN_MS);

    act(() => result.current.toggle());
    expect(result.current.muted).toBe(true);
    expect(store.get(MUTE_KEY)).toBe('1');

    await after(1000);
    expect(audioAt().volume).toBe(0);
    expect(audioAt().pause).toHaveBeenCalled();
  });

  it('unmuting plays again and fades back to the quiet level', async () => {
    const store = memoryStorage({ [MUTE_KEY]: '1' });
    const { result } = renderHook(() => useThemeAudio(THEME));
    const a = audioAt();
    a.play.mockClear();

    act(() => result.current.toggle());
    expect(result.current.muted).toBe(false);
    expect(store.get(MUTE_KEY)).toBe('0');
    expect(a.play).toHaveBeenCalled();

    await after(400);
    expect(a.volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('gives way to a clip that is heard, and comes back after it', async () => {
    renderHook(() => useThemeAudio(THEME));
    await after(FADE_IN_MS + 50);

    let hush: (() => void) | undefined;
    act(() => {
      hush = speak();
    });
    await after(300);
    expect([audioAt().volume, audioAt().paused]).toEqual([0, true]);

    act(() => hush?.());
    await after(450);
    expect(audioAt().volume).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('lets a clip be heard on the page of a title without a theme', () => {
    renderHook(() => useThemeAudio(null));

    let hush: (() => void) | undefined;
    act(() => {
      hush = speak();
    });
    act(() => hush?.());

    expect(created).toHaveLength(0);
  });

  it('waits for the end of a clip that is heard already, and stays muted for who muted it', async () => {
    const hush = speak();
    const { result } = renderHook(() => useThemeAudio(THEME));
    await after(FADE_IN_MS);
    expect(audioAt().play).not.toHaveBeenCalled();

    act(() => result.current.toggle());
    act(() => hush());
    await after(450);

    expect(result.current.muted).toBe(true);
    expect(audioAt().play).not.toHaveBeenCalled();
  });

  it('fades out AND pauses on unmount, so the theme cannot outlive the page', async () => {
    const { unmount } = renderHook(() => useThemeAudio(THEME));
    const a = audioAt();

    await after(FADE_IN_MS);
    unmount();

    await after(FADE_OUT_MS);
    expect(a.volume).toBe(0);
    expect(a.pause).toHaveBeenCalled();
  });

  it('a theme change stops the previous element even mid fade-in', async () => {
    const { rerender } = renderHook(({ url }) => useThemeAudio(url), {
      initialProps: { url: 'http://x/one.mp3' },
    });
    const first = audioAt(0);

    await act(async () => {
      vi.advanceTimersByTime(FADE_IN_MS / 3);
      rerender({ url: 'http://x/two.mp3' });
      await Promise.resolve();
    });
    await after(FADE_OUT_MS + FADE_IN_MS);

    expect(created).toHaveLength(2);
    expect(first.pause).toHaveBeenCalled();
    expect(first.volume).toBe(0);
    expect(audioAt(1).src).toBe('http://x/two.mp3');
  });
});
