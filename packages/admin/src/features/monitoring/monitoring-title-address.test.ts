import { describe, expect, it } from 'vitest';
import { monitoringTitleOf } from '#admin/features/monitoring/monitoring-title-address';

describe('monitoringTitleOf', () => {
  it('reads the kind and the TMDB id a link names', () => {
    expect(monitoringTitleOf({ kind: 'show', tmdbId: '126308' })).toEqual({
      kind: 'show',
      tmdbId: 126308,
    });
  });

  it('names no title when the kind is not one', () => {
    expect(monitoringTitleOf({ kind: 'album', tmdbId: '126308' })).toBeNull();
  });

  it('names no title when the link carries no TMDB id', () => {
    expect(monitoringTitleOf({ kind: 'movie' })).toBeNull();
  });
});
