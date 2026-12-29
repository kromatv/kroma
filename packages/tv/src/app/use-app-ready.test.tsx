import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const HOME = { ready: true, user: { id: 'u1' }, route: 'home', isAnswered: false };

const tv = vi.hoisted((): { now: object } => ({ now: {} }));

vi.mock('#tv/shared/navigation/router', () => ({
  useNav: () => ({ route: { name: Reflect.get(tv.now, 'route') } }),
}));
vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => tv.now }));
vi.mock('#tv/shared/providers/recommend', () => ({ useRecommend: () => tv.now }));

const { useAppReady, useHasScreen } = await import('./use-app-ready.hook');

beforeEach(() => {
  tv.now = HOME;
});

function open(first: Partial<Omit<typeof HOME, 'user'>> & { user?: null } = {}) {
  const onReady = vi.fn();
  tv.now = { ...HOME, ...first };
  const { rerender } = renderHook(() => useAppReady(onReady));
  const now = (more: Partial<typeof HOME>) => {
    tv.now = { ...tv.now, ...more };
    rerender();
  };
  return { onReady, now };
}

describe('the first screen of a television', () => {
  it('is a home whose rows were answered', () => {
    const { onReady, now } = open();
    const before = onReady.mock.calls.length;

    now({ isAnswered: true });
    now({ isAnswered: true });

    expect(before).toBe(0);
    expect(onReady).toHaveBeenCalledOnce();
  });

  it('is any other page as it is', () => {
    const { onReady } = open({ route: 'movie' });

    expect(onReady).toHaveBeenCalledOnce();
  });

  it('is the picker for a television that nobody is signed in on', () => {
    const { onReady } = open({ route: 'profiles', user: null });

    expect(onReady).toHaveBeenCalledOnce();
  });

  it('is not the picker while the session is on its way to the home', () => {
    const { onReady } = open({ route: 'profiles', isAnswered: true });

    expect(onReady).not.toHaveBeenCalled();
  });

  it('is nothing before the session is known', () => {
    const { onReady } = open({ route: 'profiles', user: null, ready: false });

    expect(onReady).not.toHaveBeenCalled();
  });
});

const OPENING = { route: 'profiles', user: null, ready: false } as const;

function draws(first: Parameters<typeof open>[0]) {
  vi.useFakeTimers();
  tv.now = { ...HOME, ...first };
  const { result, rerender } = renderHook(() => useHasScreen());
  const now = (more: Partial<typeof HOME>) => {
    tv.now = { ...tv.now, ...more };
    rerender();
  };
  return { result, now };
}

function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('the screen a television draws', () => {
  it('is there at once for a television that nobody is signed in on', () => {
    const { result } = draws({ route: 'profiles', user: null });

    expect(result.current).toBe(true);
  });

  it('is none while a session is being opened, then the home without the picker', () => {
    const { result, now } = draws(OPENING);
    const seen = [result.current];

    now({ ready: true, user: HOME.user });
    wait(10_000);
    seen.push(result.current);
    now({ route: 'home' });
    seen.push(result.current);

    expect(seen).toEqual([false, false, true]);
  });

  it('is the picker once a server is slow to open the session', () => {
    const { result } = draws(OPENING);
    wait(1999);
    const early = result.current;

    wait(1);

    expect([early, result.current]).toEqual([false, true]);
  });

  it('stays when the session is opened again', () => {
    const { result, now } = draws({});

    now({ ready: false });

    expect(result.current).toBe(true);
  });
});
