import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { episodeOf } from '#mobile/lib/downloads/media-item.fixture';
import { itemPlayLabel, showPlayLabel } from './play-label';

const t = (key: string, vars?: Record<string, string | number>) =>
  [key, ...Object.values(vars ?? {})].join(' ');

describe('what Play says on a film', () => {
  it('names the television it lands on, wherever the film stands', () => {
    expect(itemPlayLabel(t, { device: 'Living room', resumeSec: 90 })).toBe(
      'cast.playOn Living room',
    );
  });

  it('says where it picks up, from the first second on', () => {
    expect(itemPlayLabel(t, { device: undefined, resumeSec: 1 })).toBe('player.resumeAt 0:01');
  });

  it('says play alone for a film not started', () => {
    expect(itemPlayLabel(t, { device: undefined, resumeSec: 0 })).toBe('player.play');
  });
});

describe('what Play says on a series', () => {
  it('names the episode it starts', () => {
    expect(showPlayLabel(t, { item: episodeOf('s1'), resume: false })).toBe(
      'player.playEpisode 2 1',
    );
  });

  it('names the episode it resumes', () => {
    expect(showPlayLabel(t, { item: episodeOf('s1'), resume: true })).toBe(
      'player.resumeEpisode 2 1',
    );
  });

  it.each([{ season: null }, { episode: null }])(
    'says play alone for an episode numbered without %o',
    (missing) => {
      const item = MediaItem.parse({ ...episodeOf('s1'), ...missing });

      expect(showPlayLabel(t, { item, resume: true })).toBe('player.play');
    },
  );
});
