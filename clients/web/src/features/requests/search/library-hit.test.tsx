// @vitest-environment jsdom
import type { SearchHit } from '@kromatv/client/media';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { heldShow } from '../requests.fixture';
import { serve, showPage } from '../requests-stage.fixture';
import { LibraryHit } from './library-hit.component';

const EPISODE = {
  id: 'e5',
  title: 'silo.s02e05',
  showId: 's1',
  showTitle: 'Silo',
  season: 2,
  episode: 5,
  episodeTitle: 'Descent',
};

async function found(hit: SearchHit) {
  serve({});
  await showPage(<LibraryHit hit={hit} width={160} />);
  return screen.getByRole('link');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a title a search found in the library', () => {
  it('opens a film on its own page', async () => {
    const link = await found({ type: 'movie', item: mediaItem({ id: 'm1', title: 'Dune' }) });

    expect(link.getAttribute('aria-label')).toBe('Dune');
    expect(link.getAttribute('href')).toBe('/movies/m1');
  });

  it('opens a show on its own page', async () => {
    const link = await found({ type: 'show', show: heldShow() });

    expect(link.getAttribute('aria-label')).toBe('Silo');
    expect(link.getAttribute('href')).toBe('/shows/s1');
  });

  it('says which episode it is, and opens its show at that season', async () => {
    const link = await found({ type: 'episode', item: mediaItem(EPISODE) });

    expect(link.getAttribute('aria-label')).toBe('Descent');
    expect(link.getAttribute('href')).toBe('/shows/s1?season=2#episodes');
    expect(screen.getByText('Silo · S02E05')).toBeTruthy();
  });

  it('names an episode after its file when it has no title, and its show whole when it has no number', async () => {
    const item = mediaItem({ ...EPISODE, episodeTitle: null, season: null, episode: null });

    const link = await found({ type: 'episode', item });

    expect(link.getAttribute('aria-label')).toBe('silo.s02e05');
    expect(link.getAttribute('href')).toBe('/shows/s1#episodes');
    expect(screen.getByText('Silo')).toBeTruthy();
  });

  it('opens an episode of no known show as a title of its own', async () => {
    const link = await found({ type: 'episode', item: mediaItem({ ...EPISODE, showId: null }) });

    expect(link.getAttribute('aria-label')).toBe('Descent');
    expect(link.getAttribute('href')).toBe('/movies/e5');
    expect(screen.queryByText('Silo · S02E05')).toBeNull();
  });
});
