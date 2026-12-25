import { createKromaClient } from '@kromatv/client';
import { ContinueItem, MediaCard, MediaItem, Metadata, Show, ShowId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import {
  entryBackdrop,
  entryId,
  entryMetadata,
  entryMetaLine,
  entryPoster,
  entryProgress,
  entryTitle,
  type HomeEntry,
} from './home-entry';

const client = createKromaClient({ baseUrl: 'https://nas.test' });

const art = (over: { title?: string; poster?: string; backdrop?: string; genres?: string[] }) =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title: over.title ?? null,
    overview: null,
    genres: over.genres ?? [],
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

interface Facts {
  year?: number;
  durationMs?: number;
  progress?: number;
}

const movie = (metadata: Metadata | null = null, facts: Facts = {}): HomeEntry => ({
  type: 'movie',
  item: MediaCard.parse({
    ...catalog('itm_1', 'heat.1995', metadata),
    kind: 'movie',
    durationMs: null,
    ...facts,
  }),
});

const show = (metadata: Metadata | null = null, facts: Facts = {}): HomeEntry => ({
  type: 'show',
  show: Show.parse({
    ...catalog('shw_1', 'Andor', metadata),
    seasonCount: 1,
    episodeCount: 1,
    ...facts,
  }),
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

const t = createTranslator('en');

const crime = art({ genres: ['Action', 'Thriller', 'Crime'] });

describe('the line under a title the home puts large', () => {
  it('reads a year, a runtime and no more than two genres', () => {
    expect(entryMetaLine(t, movie(crime, { year: 1995, durationMs: 10_620_000 }))).toBe(
      '1995 · 2h57 · Action · Thriller',
    );
  });

  it('leaves out the runtime a show has no single one of', () => {
    expect(entryMetaLine(t, show(art({ genres: ['Drama'] }), { year: 2022 }))).toBe('2022 · Drama');
  });

  it('falls back to the genres alone when nothing else is known', () => {
    expect(entryMetaLine(t, movie(crime))).toBe('Action · Thriller');
  });

  it('is empty for a title carrying none of the three', () => {
    expect(entryMetaLine(t, movie())).toBe('');
  });
});

const film = (id: string) =>
  MediaItem.parse({
    ...catalog(id, 'heat.1995', null),
    kind: 'movie',
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    files: [],
  });

const resume = (itemId: string, positionMs: number, durationMs: number | null) =>
  ContinueItem.parse({
    item: film(itemId),
    positionMs,
    durationMs,
    updatedAt: '2026-01-01T00:00:00Z',
  });

describe('how far into an entry the viewer is', () => {
  it('reads a film off the titles to resume', () => {
    expect(
      entryProgress(movie(null, { durationMs: 10_620_000 }), [
        resume('itm_1', 5_310_000, 10_620_000),
      ]),
    ).toBeCloseTo(0.5, 6);
  });

  it("reads a show's own progress rather than the titles to resume", () => {
    expect(entryProgress(show(null, { progress: 40 }), [])).toBeCloseTo(0.4, 6);
  });

  it('has nothing to report for a film nobody started', () => {
    expect(entryProgress(movie(), [resume('itm_2', 60_000, 120_000)])).toBeNull();
  });

  it('has nothing to report for a show nobody started', () => {
    expect(entryProgress(show(), [])).toBeNull();
  });

  it("falls back to the film's own length where the titles to resume carry none", () => {
    const entry = movie(null, { durationMs: 10_620_000 });

    expect(entryProgress(entry, [resume('itm_1', 2_655_000, null)])).toBeCloseTo(0.25, 6);
  });

  it('has nothing to report for a film whose length nobody knows', () => {
    expect(entryProgress(movie(), [resume('itm_1', 60_000, null)])).toBeNull();
  });

  it('counts the first percent of a show', () => {
    expect(entryProgress(show(null, { progress: 1 }), [])).toBeCloseTo(0.01, 6);
  });
});
