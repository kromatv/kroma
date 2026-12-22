import type { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { episodeContext, episodeName } from './episode-lines';

const dundies = (over: Partial<MediaItem> = {}): MediaItem => ({ ...episodeOf('s1'), ...over });

describe('the line over the title of an episode', () => {
  it('names its series and its number', () => {
    expect(episodeContext(dundies())).toBe('The Office · S02E01');
  });

  it('names its series alone for an episode with no number', () => {
    expect(episodeContext(dundies({ episode: null }))).toBe('The Office');
  });

  it('says nothing over an episode whose series is unknown', () => {
    expect(episodeContext(dundies({ showTitle: null }))).toBeUndefined();
  });

  it('says nothing over a film', () => {
    expect(episodeContext({ ...movie([]), showTitle: 'The Office' })).toBeUndefined();
  });
});

describe('an episode on the page of its series', () => {
  it('goes by its number and its own title', () => {
    expect(episodeName(dundies({ episodeTitle: 'Pilot' }))).toBe('1. Pilot');
  });

  it("goes by its file's title when it has none of its own", () => {
    expect(episodeName(dundies())).toBe('1. The Dundies');
  });

  it('goes by its title alone when it has no number', () => {
    expect(episodeName(dundies({ episode: null }))).toBe('The Dundies');
  });
});
