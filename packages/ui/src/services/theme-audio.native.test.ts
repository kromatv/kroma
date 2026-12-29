// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { speak } from '#ui/lib/clip/clip-voice';
import { FADE_IN_MS, FADE_OUT_MS, TARGET_VOLUME } from '#ui/lib/theme-audio';

interface FakePlayer {
  loop: boolean;
  volume: number;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  released: boolean;
  reads: number;
  written: number;
}

let players: FakePlayer[] = [];
let sources: (string | null)[] = [];

function build(setup?: (player: unknown) => void) {
  const mustBeHeld = () => {
    if (fake.released) {
      throw new Error('NotFoundException: native shared object');
    }
  };
  const fake = {
    loop: false,
    play: vi.fn(mustBeHeld),
    pause: vi.fn(),
    released: false,
    reads: 0,
    written: 0,
    get volume() {
      fake.reads += 1;
      mustBeHeld();
      return fake.written;
    },
    set volume(next: number) {
      mustBeHeld();
      fake.written = next;
    },
  };
  setup?.(fake);
  return fake;
}

const useVideoPlayer = vi.hoisted(() => {
  // One player per source, as the real hook gives.
  const cache = new Map<string | null, unknown>();

  const hook = vi.fn((source: string | null, setup?: (player: unknown) => void) => {
    const existing = cache.get(source);
    if (existing) {
      return existing;
    }
    const built = build(setup);
    cache.set(source, built);
    players.push(built);
    sources.push(source);
    return built;
  });

  return Object.assign(hook, { reset: () => cache.clear() });
});

vi.mock('expo-video', () => ({ useVideoPlayer }));

const store = new Map<string, string>();
vi.mock('@kromatv/client', () => ({
  deviceStorage: () => ({
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  }),
}));

import { useThemeAudio } from './theme-audio.hook';

function player(): FakePlayer {
  const last = players.at(-1);
  if (!last) {
    throw new Error('the hook never built a player');
  }
  return last;
}

function level(): number {
  return player().written;
}

const MUTE_KEY = 'kroma.theme.muted';
const THEME = 'https://kroma.test/theme.mp3';

beforeEach(() => {
  players = [];
  sources = [];
  store.clear();
  useVideoPlayer.reset();
  vi.useFakeTimers();
});

describe('what the hook reports', () => {
  it('is active only when there is a theme to play', () => {
    const { result } = renderHook(({ url }) => useThemeAudio(url), {
      initialProps: { url: null as string | null },
    });
    expect(result.current.active).toBe(false);

    const withTheme = renderHook(() => useThemeAudio(THEME));
    expect(withTheme.result.current.active).toBe(true);
  });

  it('starts from the stored preference, not from its own state', () => {
    store.set(MUTE_KEY, '1');
    const { result } = renderHook(() => useThemeAudio(THEME));
    expect(result.current.muted).toBe(true);
  });
});

describe('the player it builds', () => {
  it('loops silently, so nothing is heard before the fade starts', () => {
    renderHook(() => useThemeAudio(THEME));
    expect(sources.at(-1)).toBe(THEME);
    expect(player().loop).toBe(true);
  });

  it('builds a player with no source when there is no theme', () => {
    renderHook(() => useThemeAudio(null));
    expect(sources.at(-1)).toBeNull();
    expect(player().play).not.toHaveBeenCalled();
  });
});

describe('fading in', () => {
  it('plays and ramps to the quiet level over the design’s fade', () => {
    renderHook(() => useThemeAudio(THEME));
    expect(player().play).toHaveBeenCalledOnce();

    act(() => void vi.advanceTimersByTime(FADE_IN_MS / 2));
    expect(level()).toBeGreaterThan(0);
    expect(level()).toBeLessThan(TARGET_VOLUME);

    act(() => void vi.advanceTimersByTime(FADE_IN_MS));
    expect(level()).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('never overshoots the quiet level', () => {
    renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 4));
    expect(level()).toBeLessThanOrEqual(TARGET_VOLUME);
  });

  it('stays silent when the device is muted', () => {
    store.set(MUTE_KEY, '1');
    renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));
    expect(player().play).not.toHaveBeenCalled();
    expect(level()).toBe(0);
  });

  it('fades nothing in on a player the platform already released', () => {
    renderHook(() => useThemeAudio(THEME)).unmount();
    act(() => void vi.advanceTimersByTime(FADE_OUT_MS * 2));
    player().released = true;

    renderHook(() => useThemeAudio(THEME));

    expect(player().play).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('plays nothing when there is no theme', () => {
    renderHook(() => useThemeAudio(null));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));
    expect(player().play).not.toHaveBeenCalled();
  });
});

describe('under a clip that is heard', () => {
  it('gives way to it, and comes back after it', () => {
    renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));

    let hush: (() => void) | undefined;
    act(() => {
      hush = speak();
    });
    act(() => void vi.advanceTimersByTime(300));
    expect(level()).toBe(0);
    expect(player().pause).toHaveBeenCalled();

    act(() => hush?.());
    act(() => void vi.advanceTimersByTime(450));
    expect(level()).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('starts only once it is over, and not at all without a theme or when muted', () => {
    const hush = speak();
    renderHook(() => useThemeAudio(THEME));
    const theme = player();
    renderHook(() => useThemeAudio(null));
    store.set(MUTE_KEY, '1');
    renderHook(() => useThemeAudio(`${THEME}?muted`));
    store.delete(MUTE_KEY);
    expect(players.map(({ play }) => play.mock.calls.length)).toEqual([0, 0, 0]);

    store.set(MUTE_KEY, '1');
    act(() => hush());

    expect(theme.play).not.toHaveBeenCalled();
  });
});

describe('leaving the page', () => {
  it('fades out and then PAUSES', () => {
    const { unmount } = renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));

    unmount();
    act(() => void vi.advanceTimersByTime(FADE_OUT_MS + 100));
    expect(level()).toBe(0);
    expect(player().pause).toHaveBeenCalled();
  });

  it('finishes the fade even though the screen is already gone', () => {
    const { unmount } = renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));
    const loud = level();

    unmount();
    act(() => void vi.advanceTimersByTime(FADE_OUT_MS / 2));
    expect(level()).toBeLessThan(loud);
    expect(level()).toBeGreaterThan(0);
  });

  it('stops quietly when the platform released the player mid-fade', () => {
    const { unmount } = renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));

    unmount();
    player().released = true;
    expect(() => act(() => void vi.advanceTimersByTime(FADE_OUT_MS * 2))).not.toThrow();
  });
});

describe('the mute toggle', () => {
  it('fades to silence, pauses, and persists the choice', () => {
    const { result } = renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));

    act(() => result.current.toggle());
    expect(result.current.muted).toBe(true);
    expect(store.get(MUTE_KEY)).toBe('1');

    act(() => void vi.advanceTimersByTime(500));
    expect(level()).toBe(0);
    expect(player().pause).toHaveBeenCalled();
  });

  it('plays again and fades back up when unmuted', () => {
    store.set(MUTE_KEY, '1');
    const { result } = renderHook(() => useThemeAudio(THEME));
    expect(player().play).not.toHaveBeenCalled();

    act(() => result.current.toggle());
    expect(result.current.muted).toBe(false);
    expect(store.get(MUTE_KEY)).toBe('0');
    expect(player().play).toHaveBeenCalledOnce();

    act(() => void vi.advanceTimersByTime(600));
    expect(level()).toBeCloseTo(TARGET_VOLUME, 5);
  });

  it('reads the STORE rather than its own state, so two pages agree', () => {
    const { result } = renderHook(() => useThemeAudio(THEME));
    store.set(MUTE_KEY, '1');
    act(() => result.current.toggle());
    expect(result.current.muted).toBe(false);
  });

  it('survives a player the platform already released, muted and unmuted', () => {
    const { result } = renderHook(() => useThemeAudio(THEME));
    player().released = true;

    act(() => result.current.toggle());
    act(() => result.current.toggle());

    expect(result.current.muted).toBe(false);
    expect(level()).toBe(0);
  });
});

describe('the rule that keeps the app alive', () => {
  it('NEVER reads the level back off the player', () => {
    const { result, unmount } = renderHook(() => useThemeAudio(THEME));
    act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2));
    act(() => result.current.toggle());
    act(() => void vi.advanceTimersByTime(600));
    unmount();
    act(() => void vi.advanceTimersByTime(FADE_OUT_MS * 2));
    expect(player().reads).toBe(0);
  });

  it('tolerates a released player on every write path', () => {
    const { result } = renderHook(() => useThemeAudio(THEME));
    player().released = true;
    expect(() => act(() => void vi.advanceTimersByTime(FADE_IN_MS * 2))).not.toThrow();
    expect(() => act(() => result.current.toggle())).not.toThrow();
  });
});
