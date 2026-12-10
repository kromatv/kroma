import { describe, expect, it } from 'vitest';
import { targetHref } from './admin-target';

describe('the address of a console target', () => {
  it('is its path alone when it has no query', () => {
    expect(targetHref({ to: '/admin/backup' })).toBe('/admin/backup');
  });

  it('fills each segment from its params', () => {
    const href = targetHref({
      to: '/admin/monitoring/$kind/$tmdbId',
      params: { kind: 'movie', tmdbId: '603' },
    });

    expect(href).toBe('/admin/monitoring/movie/603');
  });

  it('escapes a param that is not a plain word', () => {
    expect(targetHref({ to: '/movies/$id', params: { id: 'a/b c' } })).toBe('/movies/a%2Fb%20c');
  });

  it('leaves a segment empty when no param names it', () => {
    expect(targetHref({ to: '/movies/$id' })).toBe('/movies/');
  });

  it('writes every value that is set and skips the rest', () => {
    const href = targetHref({
      to: '/admin/history',
      search: { range: 30, user: 'u-7', item: undefined, kind: null, all: false },
    });

    expect(href).toBe('/admin/history?range=30&user=u-7&all=false');
  });
});
