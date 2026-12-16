import { createKromaClient } from '@kromatv/client';
import { MediaCard, Metadata, Show, ShowId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import {
  entryBackdrop,
  entryId,
  entryMetadata,
  entryPoster,
  entryTitle,
  type HomeEntry,
} from './home-entry';

const client = createKromaClient({ baseUrl: 'https://nas.test' });

const art = (over: { title?: string; poster?: string; backdrop?: string }) =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title: over.title ?? null,
    overview: null,
    genres: [],
    posterUrl: over.poster,
    backdropUrl: over.backdrop,
    tmdbUrl: 'https://tmdb.test/1',
  });

const catalog = (id: string, title: string, metadata: Metadata | null) => ({
  id,
  title,
  year: null,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata,
});

const movie = (metadata: Metadata | null = null): HomeEntry => ({
  type: 'movie',
  item: MediaCard.parse({
    ...catalog('itm_1', 'heat.1995', metadata),
    kind: 'movie',
    durationMs: null,
  }),
});

const show = (metadata: Metadata | null = null): HomeEntry => ({
  type: 'show',
  show: Show.parse({ ...catalog('shw_1', 'Andor', metadata), seasonCount: 1, episodeCount: 1 }),
});

describe('a home entry, which is a film or a show', () => {
  it('is known by the id of the film it carries', () => {
    expect(entryId(movie())).toBe('itm_1');
  });

  it('is known by the id of the show it carries', () => {
    expect(entryId(show())).toBe('shw_1');
  });

  it('reads its metadata off whichever half it carries', () => {
    const metadata = art({ title: 'Heat' });

    expect(entryMetadata(movie(metadata))).toEqual(metadata);
    expect(entryMetadata(show(metadata))).toEqual(metadata);
  });

  it('has no metadata before the title is matched', () => {
    expect(entryMetadata(show())).toBeNull();
  });
});

describe('the name an entry is shown under', () => {
  it("is the catalogue's name once the title is matched", () => {
    expect(entryTitle(movie(art({ title: 'Heat' })))).toBe('Heat');
  });

  it('is the name the file gave it before then', () => {
    expect(entryTitle(movie())).toBe('heat.1995');
  });
});

describe('the art an entry is drawn on', () => {
  it('stands a film on its poster, at the width it is drawn', () => {
    const entry = movie(art({ poster: '/api/images/heat.webp' }));

    expect(entryPoster(client, entry, 160)).toMatch(
      /^https:\/\/nas\.test\/api\/images\/heat\.webp\?w=\d+$/,
    );
  });

  it("stands a show with no poster of its own on the server's placeholder", () => {
    expect(entryPoster(client, show())).toBe(
      client.media.artwork.showPosterUrl(ShowId.parse('shw_1')),
    );
  });

  it('lays a title on its backdrop at 16:9', () => {
    const entry = show(art({ backdrop: '/api/images/andor.webp', poster: '/api/images/p.webp' }));

    expect(entryBackdrop(client, entry)).toBe('https://nas.test/api/images/andor.webp');
  });

  it('falls back to the poster where the title has no backdrop', () => {
    const entry = movie(art({ poster: '/api/images/heat.webp' }));

    expect(entryBackdrop(client, entry)).toBe('https://nas.test/api/images/heat.webp');
  });
});
