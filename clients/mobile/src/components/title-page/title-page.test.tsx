// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const pulled = vi.hoisted(() => vi.fn());

vi.mock('react-native-reanimated', async () => {
  const { ScrollView } = await import('react-native');
  return {
    default: { ScrollView },
    useSharedValue: () => ({ set: pulled }),
    useAnimatedScrollHandler:
      (moved: (event: unknown) => void) =>
      ({ nativeEvent }: { nativeEvent: unknown }) =>
        moved(nativeEvent),
  };
});
vi.mock('#mobile/components/detail-hero.component', () => ({
  DetailHero: ({ title, art }: { title: string; art: string }) => <h1>{`${title} ${art}`}</h1>,
}));

const { TitlePage } = await import('./title-page.component');

const page = () => (
  <TitlePage art="/api/images/dune.jpg" seed="i1" title="Dune">
    <p>under the hero</p>
  </TitlePage>
);

describe('the page of a title', () => {
  it('asks for its artwork at the width of the window, over what it holds', () => {
    render(page());

    expect(screen.getByRole('heading').textContent).toMatch(/^Dune \/api\/images\/dune\.jpg\?w=/);
    expect(screen.getByText('under the hero')).toBeTruthy();
  });

  it('tells its hero how far the page was pulled', () => {
    const { container } = render(page());
    const [scroller] = container.children;

    fireEvent.scroll(scroller ?? container);

    expect(pulled).toHaveBeenCalledWith(0);
  });
});
