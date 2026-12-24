import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import { filmMoment } from './film-moment';

const { markers } = MediaItem.parse({
  ...movie([]),
  markers: [
    { kind: 'credits', startMs: 100_000, endMs: 120_000 },
    { kind: 'intro', startMs: 10_000, endMs: 30_000 },
  ],
});

describe('what the markers say of a moment', () => {
  it.each([
    [9.9, null],
    [10, 30],
    [29.9, 30],
    [30, null],
    [110, null],
  ])('at %s s, the intro ends at %s', (sec, end) => {
    expect(filmMoment({ markers }, sec).introEndSec).toBe(end);
  });

  it.each([
    [15, false],
    [99.9, false],
    [100, true],
    [130, true],
  ])('at %s s, the credits roll: %s', (sec, rolling) => {
    expect(filmMoment({ markers }, sec).inCredits).toBe(rolling);
  });

  it('says nothing of a film without markers', () => {
    expect(filmMoment({ markers: null }, 15)).toEqual({ introEndSec: null, inCredits: false });
  });
});
