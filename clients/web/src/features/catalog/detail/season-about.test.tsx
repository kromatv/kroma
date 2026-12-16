// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { SeasonAbout } from './season-about.component';

vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'development');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

afterEach(cleanup);

const SEASON: TitleSeason = {
  number: 2,
  name: null,
  ownName: null,
  overview: null,
  poster: null,
  episodeCount: 1,
  episodesAvailable: 1,
  available: true,
  requested: false,
  airDate: null,
  episodes: [],
  missing: [],
  cast: [],
};

function about(season: Partial<TitleSeason>) {
  return render(
    <I18nProvider locale="en">
      <SeasonAbout season={{ ...SEASON, ...season }} />
    </I18nProvider>,
  );
}

it('shows the name of a season under its number, with its summary', () => {
  about({ ownName: 'Book Two: Earth', overview: 'Aang looks for an earthbender.' });

  expect(screen.getByText('Season 2')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Book Two: Earth' })).toBeTruthy();
  expect(screen.getByText('Aang looks for an earthbender.')).toBeTruthy();
});

it('names a season with a summary and no name of its own by its number', () => {
  about({ overview: 'Aang looks for an earthbender.' });

  expect(screen.getByRole('heading', { name: 'Season 2' })).toBeTruthy();
  expect(screen.getAllByText('Season 2')).toHaveLength(1);
});

it('shows nothing for a season with neither a name nor a summary of its own', () => {
  const { container } = about({});

  expect(container.textContent).toBe('');
});
