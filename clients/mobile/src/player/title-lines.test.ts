import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { episodeLine, headline, ownTitle } from './title-lines';

const FILM = movie([]);
const EPISODE = episodeOf('office');

const metadata = {
  provider: 'tmdb',
  tmdbId: 1,
  title: 'The Named',
  overview: null,
  genres: [],
  tmdbUrl: 'https://tmdb.test/1',
};

const known = (item: MediaItem) => MediaItem.parse({ ...item, metadata });

describe('the lines that name what plays', () => {
  it('call a title as the catalogue does, else as its file does', () => {
    expect(ownTitle(known(FILM))).toBe('The Named');
    expect(ownTitle(FILM)).toBe('Heat');
    expect(headline(known(FILM))).toBe('The Named');
  });

  it('say nothing under a film', () => {
    expect(episodeLine(FILM)).toBe('');
  });

  it('put the series of an episode over its place and its name', () => {
    expect(headline(EPISODE)).toBe('The Office');
    expect(episodeLine(EPISODE)).toBe('S02E01 · The Dundies');
    expect(episodeLine(known(EPISODE))).toBe('S02E01 · The Named');
  });

  it('keep the place of an episode whose series is unknown', () => {
    const orphan = { ...EPISODE, showTitle: null };

    expect(headline(orphan)).toBe('The Dundies');
    expect(episodeLine(orphan)).toBe('S02E01');
  });
});
