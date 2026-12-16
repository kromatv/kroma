// @vitest-environment jsdom

import { Season } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string) => key,
}));

const { SeasonOverview } = await import('./season-overview.component');

afterEach(cleanup);

it('shows the summary of the season on screen', () => {
  const season = Season.parse({
    number: 2,
    overview: 'Aang looks for an earthbender.',
    episodes: [],
  });

  render(<SeasonOverview season={season} />);

  expect(screen.getAllByText('Aang looks for an earthbender.').length).toBeGreaterThan(0);
});

it('shows nothing for a season with no summary of its own', () => {
  const season = Season.parse({ number: 2, episodes: [] });

  const { container } = render(<SeasonOverview season={season} />);

  expect(container.textContent).toBe('');
});
