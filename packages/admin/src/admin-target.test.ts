import { describe, expect, it } from 'vitest';
import { modulePageTarget, pathShows, targetHref } from './admin-target';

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

  it('writes a splat param whole, each of its segments escaped', () => {
    const href = targetHref({ to: '/admin/$', params: { _splat: 'downloads/a b' } });

    expect(href).toBe('/admin/downloads/a%20b');
  });

  it('leaves a splat empty when no param names it', () => {
    expect(targetHref({ to: '/admin/$' })).toBe('/admin/');
  });
});

describe('the target of a module page', () => {
  it('mounts a page under /admin/ in the console', () => {
    expect(modulePageTarget({ to: '/admin/downloads' })).toEqual({
      to: '/admin/$',
      params: { _splat: 'downloads' },
    });
  });

  it('mounts any other page in the app', () => {
    expect(modulePageTarget({ to: '/lights' })).toEqual({
      to: '/$',
      params: { _splat: 'lights' },
    });
  });
});

describe('whether a path shows a page', () => {
  it('shows the page it names', () => {
    expect(pathShows('/admin/users', { href: '/admin/users' })).toBe(true);
  });

  it('shows a page under it unless asked for that page alone', () => {
    expect(pathShows('/admin/modules/tv.kroma.vpn', { href: '/admin/modules' })).toBe(true);
    expect(pathShows('/admin/logs', { href: '/admin', exact: true })).toBe(false);
  });

  it('does not take a page that only starts with the same letters', () => {
    expect(pathShows('/admin/users-old', { href: '/admin/users' })).toBe(false);
  });
});
