import { KitProvider } from '@kromatv/ui/kit';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import { ScrollView, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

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

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const broken = { now: false };

function Fragile() {
  if (broken.now) {
    throw new Error('x is undefined');
  }
  return <Text>drawn</Text>;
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

    expect(under).toHaveProperty('style.height', '135px');
    expect(below).toHaveProperty('style.height', '32px');
  });

  it('is left as it is where no bar is shown', () => {
    expect(pageUnder({ shown: false }).ground).toBeNull();
  });

  it('that cannot be drawn says so in its place, and is drawn again when asked to', () => {
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    broken.now = true;
    render(<KitProvider>{underBar({ children: <Fragile /> })}</KitProvider>);
    const said = [screen.queryByText('crash.title'), screen.queryByText('x is undefined')];

    broken.now = false;
    fireEvent.click(screen.getByText('error.retry'));

    expect(said).not.toContain(null);
    expect(screen.queryByText('drawn')).not.toBeNull();
  });
});
