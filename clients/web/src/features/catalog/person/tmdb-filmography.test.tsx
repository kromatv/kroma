// @vitest-environment jsdom
import type { TmdbCredit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

vi.mock('#web/shared/ui/posters/tile-grid.component', () => ({
  TileGrid: ({ children }: { children: (width: number) => ReactNode }) => (
    <div>{children(194)}</div>
  ),
}));

const { TmdbFilmography } = await import('./tmdb-filmography.component');

afterEach(cleanup);

const CREDITS: TmdbCredit[] = [
  { tmdbId: 603, title: 'The Matrix', mediaType: 'movie', year: 1999, character: 'Neo' },
  { tmdbId: 1399, title: 'Severance', mediaType: 'tv' },
  { tmdbId: 438_631, title: 'Dune', mediaType: 'movie', year: 2021, job: 'Director' },
];

const page = () =>
  showPages({
    '/': () => (
      <I18nProvider locale="en">
        <TmdbFilmography credits={CREDITS} />
      </I18nProvider>
    ),
    ...NOWHERE,
  });

describe('TmdbFilmography', () => {
  it("opens each credit's discover page, a series under tv", async () => {
    await page();

    expect(screen.getByLabelText('The Matrix').getAttribute('href')).toBe('/discover/movie/603');
    expect(screen.getByLabelText('Severance').getAttribute('href')).toBe('/discover/tv/1399');
  });

  it('captions a credit with its year and the character played', async () => {
    await page();

    expect(screen.getByText('1999')).toBeTruthy();
    expect(screen.getByText('· Neo')).toBeTruthy();
  });

  it('captions a credit with neither by its title alone', async () => {
    await page();

    expect(screen.getAllByText('Severance')).toHaveLength(1);
    expect(screen.queryAllByText(/^·/)).toHaveLength(2);
  });

  it('captions a credit the person worked on with the job held', async () => {
    await page();

    expect(screen.getByText('· Director')).toBeTruthy();
  });
});
