import { KitProvider } from '@kromatv/ui/kit';
import { renderHook } from '@testing-library/react';
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useBarRoom, useFilledPage, useUnderBar } from './bar-room.hook';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

interface Phone {
  shown: boolean;
  glass: boolean;
}

function phone({ shown, glass }: Phone) {
  return function Phone({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <KitProvider config={{ glass: glass ? () => null : undefined }}>
        <HeaderShownContext value={shown}>
          <HeaderHeightContext value={shown ? 103 : 0}>{children}</HeaderHeightContext>
        </HeaderShownContext>
      </KitProvider>
    );
  };
}

const room = (on: Phone) => renderHook(useBarRoom, { wrapper: phone(on) }).result.current;

describe('the room a page leaves for the bar', () => {
  it('is the height of a glass bar, which stands over the page', () => {
    expect(room({ shown: true, glass: true })).toEqual({ fixed: 103, scrolling: 0, bar: 103 });
  });

  it('is nothing under a bar that takes its own', () => {
    expect(room({ shown: true, glass: false })).toEqual({ fixed: 0, scrolling: 0, bar: 0 });
  });

  it('is the status bar where there is no bar', () => {
    expect(room({ shown: false, glass: true })).toEqual({ fixed: 59, scrolling: 59, bar: 0 });
  });
});

describe('a scroller at the top of a page', () => {
  it('starts below the bar the system draws, and wherever it is put without one', () => {
    const under = renderHook(useUnderBar, { wrapper: phone({ shown: true, glass: true }) });
    const bare = renderHook(useUnderBar, { wrapper: phone({ shown: false, glass: true }) });

    expect(under.result.current.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(bare.result.current.contentInsetAdjustmentBehavior).toBe('never');
  });
});

describe('a page that fills the screen', () => {
  it.each([
    ['a glass bar and the bottom edge', { shown: true, glass: true }, 137],
    ['the bottom edge under a bar that takes its own room', { shown: true, glass: false }, 34],
    ['nothing where there is no bar', { shown: false, glass: true }, 0],
  ])('leaves out %s', (_what, on, marginBottom) => {
    const { result } = renderHook(useFilledPage, { wrapper: phone(on) });

    expect(result.current).toEqual({ flexGrow: 1, marginBottom });
  });
});
