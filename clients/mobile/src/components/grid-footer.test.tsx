// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@kromatv/app', () => ({ posterWidth: () => 120 }));

const { GridFooter } = await import('./grid-footer.component');

afterEach(cleanup);

const card = (key: string, title: string) => ({
  key,
  title,
  subtitle: '2016',
  poster: null,
  route: `/discover/movie/${key}`,
});

describe('what a poster grid sets after its rows', () => {
  it('sets a second section under its heading, in the grid columns', () => {
    const { container } = render(
      <GridFooter
        bleed={{}}
        cols={4}
        cardW={80}
        more={{ heading: <h2>Filmography</h2>, cards: [card('1', 'Arrival'), card('2', 'Enemy')] }}
      />,
    );

    expect(screen.getByRole('heading').textContent).toBe('Filmography');
    expect(screen.getByText('Arrival')).toBeTruthy();
    expect(screen.getAllByText('2016')).toHaveLength(2);
    expect(container.innerHTML).toContain('width: 25%');
  });

  it('sets the plain footer when there is no section', () => {
    render(<GridFooter bleed={{}} cols={3} cardW={80} footer={<p>The end</p>} />);

    expect(screen.getByText('The end')).toBeTruthy();
  });

  it('sets nothing when given nothing', () => {
    const { container } = render(<GridFooter bleed={{}} cols={3} cardW={80} />);

    expect(container.textContent).toBe('');
  });
});
