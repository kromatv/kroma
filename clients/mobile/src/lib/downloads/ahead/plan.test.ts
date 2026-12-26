import type { MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import type { DownloadEntry } from '../store';
import { type OnPhone, planAhead } from './plan';

const sized = (id: string, size: number): MediaItem =>
  mediaItem(id, { files: [{ ...mediaItem(id), id: `${id}_file`, size, probed: true }] });

const entry = (id: string): DownloadEntry => ({
  itemId: id,
  item: mediaItem(id),
  fileUri: `file:///docs/${id}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-01-01T00:00:00Z',
});

const phone = (here: string[], taken: string[] = []): OnPhone => ({
  entries: here.map(entry),
  taken,
});

function planned(titles: MediaItem[], on: OnPhone, room: number) {
  const { take, drop, taken } = planAhead(titles, on, room);
  return { take: take.map(({ id }) => id), drop: drop.map(({ itemId }) => itemId), taken };
}

describe('planAhead', () => {
  it('takes the first titles that fit, and a smaller one behind a title too large', () => {
    const titles = [sized('a', 4), sized('b', 9), sized('c', 5), sized('d', 2)];

    expect(planned(titles, phone([]), 10)).toEqual({
      take: ['a', 'c'],
      drop: [],
      taken: ['a', 'c'],
    });
  });

  it('changes nothing once its titles are on the phone', () => {
    const titles = [sized('a', 4), sized('c', 5), sized('d', 2)];

    expect(planned(titles, phone(['a', 'c'], ['a', 'c']), 10)).toEqual({
      take: [],
      drop: [],
      taken: ['a', 'c'],
    });
  });

  it('drops what it took once that is watched, and takes the next in its place', () => {
    const titles = [sized('b', 4), sized('c', 4)];

    expect(planned(titles, phone(['a', 'b'], ['a', 'b']), 8)).toEqual({
      take: ['c'],
      drop: ['a'],
      taken: ['b', 'c'],
    });
  });

  it('drops the last ones when the room gets smaller', () => {
    const titles = [sized('a', 4), sized('b', 4)];

    expect(planned(titles, phone(['a', 'b'], ['a', 'b']), 5)).toMatchObject({
      take: [],
      drop: ['b'],
    });
  });

  it('leaves alone what was downloaded by hand, which takes none of its room', () => {
    const titles = [sized('a', 9), sized('b', 4)];

    expect(planned(titles, phone(['a', 'seen']), 5)).toEqual({
      take: ['b'],
      drop: [],
      taken: ['b'],
    });
  });

  it('does not bring back a title deleted by hand while it is still ahead', () => {
    const titles = [sized('a', 4), sized('b', 4)];

    const plan = planned(titles, phone([], ['a', 'long gone']), 10);

    expect(plan).toEqual({ take: ['b'], drop: [], taken: ['b', 'a'] });
  });

  it('passes over a title whose size nobody knows', () => {
    expect(planned([mediaItem('a')], phone([]), 10)).toEqual({ take: [], drop: [], taken: [] });
  });
});
