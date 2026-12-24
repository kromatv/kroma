// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pulled = vi.hoisted(() => vi.fn());

vi.mock('expo-router', async () => ({
  Stack: (await import('#mobile/components/stack.fixture')).stackStub,
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-reanimated', async () => {
  const { ScrollView, View } = await import('react-native');
  return {
    default: { ScrollView, View },
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: number) => ({ value, set: pulled }),
    useAnimatedScrollHandler:
      (moved: (event: unknown) => void) =>
      ({ nativeEvent }: { nativeEvent: unknown }) =>
        moved(nativeEvent),
  };
});
vi.mock('#mobile/lib/hero-height', () => ({ heroHeight: () => 480, heroArtWidth: () => 780 }));
vi.mock('#mobile/components/detail-hero.component', () => ({
  DetailHero: ({ title, art }: { title: string; art: string }) => <h1>{`${title} ${art}`}</h1>,
}));

const { TitlePage } = await import('./title-page.component');

afterEach(cleanup);

const page = () => (
  <TitlePage art="/api/images/dune.jpg" seed="i1" title="Dune">
    <p>under the hero</p>
  </TitlePage>
);

describe('the page of a title', () => {
  it('lends its title to the bar over it, out of sight until the hero has gone', () => {
    render(page());

    const name = within(screen.getByRole('banner')).getByText('Dune');

    expect(name.parentElement?.style.opacity).toBe('0');
  });

  it('asks for its artwork at the width of the window, over what it holds', () => {
    render(page());

    expect(screen.getByRole('heading').textContent).toMatch(/^Dune \/api\/images\/dune\.jpg\?w=/);
    expect(screen.getByText('under the hero')).toBeTruthy();
  });

  it('tells its hero how far the page was pulled', () => {
    const { container } = render(page());
    const [bar] = screen.getAllByRole('banner');

    fireEvent.scroll(bar?.nextElementSibling ?? container);

    expect(pulled).toHaveBeenCalledWith(0);
  });
});
