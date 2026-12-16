// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ useRouter: () => ({ back: vi.fn(), canGoBack: () => true }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-reanimated', async () => {
  const { View } = await import('react-native');
  return { default: { View }, useAnimatedStyle: () => ({}) };
});
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { DetailHero } = await import('./detail-hero.component');

function logoIn(container: HTMLElement): HTMLImageElement {
  const logo = container.querySelector<HTMLImageElement>('img[src="https://img/logo.png"]');
  if (!logo) {
    throw new Error('no logo drawn');
  }
  return logo;
}

afterEach(cleanup);

describe('the hero of a title page', () => {
  it('sets the title as the page heading, over its meta line', () => {
    render(
      <DetailHero
        art={null}
        seed="itm_1"
        title="Dune : Deuxième partie"
        context="Dune · S1 E1"
        meta="2024 · 2h46"
      />,
    );

    expect(screen.getByRole('heading').textContent).toContain('Deuxième partie');
    expect(screen.getByText('Dune · S1 E1')).toBeTruthy();
    expect(screen.getByText('2024 · 2h46')).toBeTruthy();
  });

  it('draws the title logo in place of the text, named for a screen reader', () => {
    const { container } = render(
      <DetailHero art={null} seed="itm_1" title="Dune" logo="https://img/logo.png" />,
    );

    expect(screen.getByRole('heading', { name: 'Dune' })).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
    expect(logoIn(container)).toBeTruthy();
  });

  it('falls back to the title text when the logo fails to load', () => {
    const { container } = render(
      <DetailHero art={null} seed="itm_1" title="Dune" logo="https://img/logo.png" />,
    );

    fireEvent.error(logoIn(container));

    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('keeps a way back', () => {
    render(<DetailHero art={null} seed="itm_1" title="Dune" />);

    expect(screen.getByRole('button', { name: 'common.back' })).toBeTruthy();
  });
});
