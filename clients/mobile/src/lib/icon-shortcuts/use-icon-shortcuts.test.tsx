// @vitest-environment jsdom

import { render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IconShortcut } from '../../../modules/icon-shortcuts';

const phone = vi.hoisted(() => {
  const state: { items: unknown[] | undefined; answer: ((target: string) => void) | null } = {
    items: [],
    answer: null,
  };
  return {
    state,
    set: vi.fn(async (_shortcuts: IconShortcut[]) => undefined),
    router: { navigate: vi.fn(), dismissTo: vi.fn() },
    play: vi.fn(async () => undefined),
    translate: (key: string) => key,
  };
});

vi.mock('expo-router', () => ({ useRouter: () => phone.router }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => phone.translate }));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: phone.play }) }));
vi.mock('#mobile/lib/resume-list.hook', () => ({
  useResumeList: () => ({ data: phone.state.items }),
}));
vi.mock('../../../modules/icon-shortcuts', () => ({
  setIconShortcuts: phone.set,
  answerIconShortcuts: (answer: (target: string) => void) => {
    phone.state.answer = answer;
    return () => {
      phone.state.answer = null;
    };
  },
}));

const { IconShortcuts } = await import('./icon-shortcuts.component');
const { useIconShortcuts } = await import('./use-icon-shortcuts.hook');

const published = () => phone.set.mock.lastCall?.[0].map(({ id }) => id);

beforeEach(() => {
  vi.clearAllMocks();
  phone.state.items = [];
  phone.state.answer = null;
});

describe('useIconShortcuts', () => {
  it('waits for what can be resumed before setting the shortcuts', () => {
    phone.state.items = undefined;
    const { rerender } = renderHook(() => useIconShortcuts());

    const waiting = phone.set.mock.calls.length;
    phone.state.items = [];
    rerender();

    expect(waiting).toBe(0);
    expect(published()).toEqual(['search', 'mylist', 'downloads']);
  });

  it('removes the shortcuts and stops answering once the profile is left', () => {
    const { unmount } = renderHook(() => useIconShortcuts());

    unmount();

    expect(published()).toEqual([]);
    expect(phone.state.answer).toBeNull();
  });

  it('keeps going when the system refuses the shortcuts', () => {
    phone.set.mockRejectedValue(new Error('rate limited'));

    const { unmount } = renderHook(() => useIconShortcuts());

    expect(unmount).not.toThrow();
  });

  it.each(['search', 'mylist'])('goes back down to the tabs for %s', (page) => {
    renderHook(() => useIconShortcuts());

    phone.state.answer?.(page);

    expect(phone.router.dismissTo).toHaveBeenCalledExactlyOnceWith(`/${page}`);
  });

  it('opens the downloads over the page shown', () => {
    renderHook(() => useIconShortcuts());

    phone.state.answer?.('downloads');

    expect(phone.router.navigate).toHaveBeenCalledExactlyOnceWith('/downloads');
  });

  it('plays the title to go on with where play lands now', () => {
    renderHook(() => useIconShortcuts());

    phone.state.answer?.('play:e1');

    expect(phone.play).toHaveBeenCalledExactlyOnceWith('e1');
  });
});

describe('IconShortcuts', () => {
  it('draws nothing', () => {
    const { container } = render(<IconShortcuts />);

    expect(container.childElementCount).toBe(0);
  });
});
