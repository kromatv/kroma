// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import { ScrollView, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).movingStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

const { underBar } = await import('./under-bar-layout');

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
});

const followed = vi.fn();

function Page() {
  return (
    <ScrollView testID="page" {...useUnderBar(followed)}>
      <Text>Users</Text>
    </ScrollView>
  );
}

interface Bar {
  shown?: boolean;
  glass?: () => null;
}

function pageUnder({ shown = true, glass }: Bar = {}) {
  render(
    <KitProvider config={{ glass }}>
      <HeaderShownContext value={shown}>
        <HeaderHeightContext value={103}>{underBar({ children: <Page /> })}</HeaderHeightContext>
      </HeaderShownContext>
    </KitProvider>,
  );
  const page = screen.getByTestId('page');
  return { page, ground: page.nextElementSibling };
}

function scroll(page: HTMLElement, y: number) {
  page.scrollTop = y;
  fireEvent.scroll(page);
}

describe('a page under the bar', () => {
  it('is covered behind the bar only once it has left its start', () => {
    const { page, ground } = pageUnder();

    expect(ground).toHaveProperty('style.opacity', '0');

    scroll(page, 24);

    expect(ground).toHaveProperty('style.opacity', '1');
  });

  it('still follows its own scroller', () => {
    const { page } = pageUnder();

    scroll(page, 24);

    expect(followed).toHaveBeenCalledOnce();
  });

  it('is covered from the top of the screen under a glass bar, and from its foot under any other', () => {
    const under = pageUnder({ glass: () => null }).ground?.firstElementChild;
    cleanup();
    const below = pageUnder().ground?.firstElementChild;

    expect(under).toHaveProperty('style.height', '131px');
    expect(below).toHaveProperty('style.height', '28px');
  });

  it('is left as it is where no bar is shown', () => {
    expect(pageUnder({ shown: false }).ground).toBeNull();
  });
});
