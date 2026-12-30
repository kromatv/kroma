import { FlagsProvider } from '@kromatv/core/react';
import type { GridHandle, NodeHandle } from '@kromatv/ui/kit';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageCtx, TopBarCtx } from '#tv/shared/navigation/focus-places';
import { TvNavProvider, useNav } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { useTopFirst } from '#tv/shared/navigation/top-first.hook';

const place = (): NodeHandle => ({ focus: vi.fn(), forget: vi.fn() });

const bar = { current: place() };
const page = { current: place() };
const screens = stubScreens();
const leave = vi.fn();

beforeEach(() => {
  bar.current = place();
  page.current = place();
  leave.mockClear();
});

function open(flags: { newTv: boolean }) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <FlagsProvider value={flags}>
      <TvNavProvider screens={screens}>
        <TopBarCtx value={bar}>
          <PageCtx value={page}>{children}</PageCtx>
        </TopBarCtx>
      </TvNavProvider>
    </FlagsProvider>
  );
  const { result } = renderHook(
    () => ({ nav: useNav(), top: useTopFirst<NodeHandle | GridHandle>(leave) }),
    { wrapper },
  );
  return {
    go: (to: 'home' | 'search') => act(() => result.current.nav.reset(to)),
    scroll: (to: 'down' | 'top') => act(() => result.current.top.onScrolledChange(to === 'down')),
    startAt: (start: NodeHandle | GridHandle) => {
      result.current.top.start.current = start;
    },
    back: () => result.current.top.onBack?.(),
  };
}

describe('Back on a section of the top bar', () => {
  it('goes up to the first row, then to the section in the bar', () => {
    const { go, scroll, startAt, back } = open({ newTv: true });
    const first = place();
    go('home');
    startAt(first);
    scroll('down');

    back();

    expect(first.focus).toHaveBeenCalledOnce();
    expect(bar.current.focus).toHaveBeenCalledOnce();
    expect(page.current.forget).toHaveBeenCalledOnce();
    expect(leave).not.toHaveBeenCalled();
  });

  it('takes a grid back to its first titles', () => {
    const { go, scroll, startAt, back } = open({ newTv: true });
    const grid = { toStart: vi.fn() };
    go('home');
    startAt(grid);
    scroll('down');

    back();

    expect(grid.toStart).toHaveBeenCalledOnce();
    expect(bar.current.focus).toHaveBeenCalledOnce();
  });

  it('leaves from the top of the page', () => {
    const { go, scroll, back } = open({ newTv: true });
    go('home');
    scroll('down');
    scroll('top');

    back();

    expect(leave).toHaveBeenCalledOnce();
  });

  it('leaves from anywhere with the switch off', () => {
    const { go, scroll, back } = open({ newTv: false });
    go('home');
    scroll('down');

    back();

    expect(leave).toHaveBeenCalledOnce();
    expect(bar.current.focus).not.toHaveBeenCalled();
  });
});
