import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { shelvesOf } from './shelves';

const kept = (item: MediaItem): DownloadEntry => ({
  itemId: item.id,
  item,
  fileUri: '',
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '',
});

const film = (id: string) => kept(MediaItem.parse({ ...movie([]), id }));

const episode = (show: string, season: number, number: number) =>
  kept(
    MediaItem.parse({
      ...episodeOf(show),
      id: `${show}-${season}-${number}`,
      showTitle: show,
      season,
      episode: number,
    }),
  );

const shown = (entries: DownloadEntry[]) =>
  shelvesOf(entries).map(({ show, entries: held }) => [show, held.map(({ itemId }) => itemId)]);

describe('what the phone holds', () => {
  it('is empty with nothing on it', () => {
    expect(shelvesOf([])).toEqual([]);
  });

  it('puts the episodes of a show together, in the order they are watched', () => {
    const entries = [episode('office', 2, 1), episode('office', 1, 9), episode('office', 1, 2)];

    expect(shown(entries)).toEqual([['office', ['office-1-2', 'office-1-9', 'office-2-1']]]);
  });

  it('puts an episode nothing numbers before the others', () => {
    const special = kept(
      MediaItem.parse({
        ...episodeOf('office'),
        id: 'special',
        showTitle: 'office',
        season: null,
        episode: null,
      }),
    );

    expect(shown([episode('office', 1, 1), special])).toEqual([
      ['office', ['special', 'office-1-1']],
    ]);
  });

  it('puts the films and the lone episodes together, the last downloaded first', () => {
    const entries = [film('dune'), episode('office', 1, 1), film('heat')];

    expect(shown(entries)).toEqual([[null, ['heat', 'office-1-1', 'dune']]]);
  });

  it('starts with the shelf that got the last download', () => {
    const entries = [film('dune'), episode('bear', 1, 1), episode('bear', 1, 2)];

    expect(shown(entries)).toEqual([
      ['bear', ['bear-1-1', 'bear-1-2']],
      [null, ['dune']],
    ]);
  });
});
