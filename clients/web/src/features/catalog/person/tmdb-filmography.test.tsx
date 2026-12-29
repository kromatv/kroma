import type { TmdbCredit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TmdbFilmography } from '#web/features/catalog/person/tmdb-filmography.component';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

class QuietResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
}

const CREDITS: TmdbCredit[] = [
  { tmdbId: 603, title: 'The Matrix', mediaType: 'movie', year: 1999, character: 'Neo' },
  { tmdbId: 1399, title: 'Severance', mediaType: 'tv' },
  { tmdbId: 438_631, title: 'Dune', mediaType: 'movie', year: 2021, job: 'Director' },
];

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', QuietResizeObserver);
  vi.stubGlobal('innerHeight', 600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1046);
});

const page = (credits: readonly TmdbCredit[] = CREDITS) =>
  showPages({
    '/': () => (
      <I18nProvider locale="en">
        <TmdbFilmography credits={credits} />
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

  it('draws the credits around the screen and leaves the rest of a long career for later', async () => {
    const career = Array.from({ length: 200 }, (_, n): TmdbCredit => ({
      tmdbId: n + 1,
      title: `Film ${n + 1}`,
      mediaType: 'movie',
    }));

    await page(career);

    expect(screen.getByLabelText('Film 1')).toBeTruthy();
    expect(screen.queryByLabelText('Film 100')).toBeNull();
  });
});
