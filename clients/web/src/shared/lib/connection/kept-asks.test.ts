// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { asksOf, keepAsks, keepsAsks } from './kept-asks';

const USERS = '/admin/users';

describe('what a page asks', () => {
  it('is kept for the pages of the console alone', () => {
    const pages = ['/admin', '/admin/modules/tv.kroma.vpn', '/administrator', '/movies', '/'];

    expect(pages.filter(keepsAsks)).toEqual(['/admin', '/admin/modules/tv.kroma.vpn']);
  });

  it('is nothing on a page never opened here', () => {
    expect(asksOf(USERS)).toEqual([]);
  });

  it('is what its last visit asked', () => {
    keepAsks(USERS, ['/api/admin/users', '/api/auth/config']);

    expect(asksOf(USERS)).toEqual(['/api/admin/users', '/api/auth/config']);
    expect(asksOf('/admin/history')).toEqual([]);
  });

  it('gathers the visits of a day, as one back within seconds asks for less', () => {
    keepAsks(USERS, ['/api/admin/users', '/api/invites']);

    keepAsks(USERS, ['/api/admin/users']);

    expect(asksOf(USERS)).toEqual(['/api/admin/users', '/api/invites']);
  });

  it('forgets on another day what the page no longer asks', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 23) });
    keepAsks(USERS, ['/api/admin/gone']);
    vi.setSystemTime(new Date(2026, 11, 30, 1));

    keepAsks(USERS, ['/api/admin/users']);

    expect(asksOf(USERS)).toEqual(['/api/admin/users']);
  });

  it('leaves out an ask that names a moment, which never comes twice', () => {
    keepAsks(USERS, [
      '/api/admin/users',
      '/api/admin/plays?since=1798502400',
      '/api/admin/plays?from=2026-12-29T00:00:00Z',
    ]);

    expect(asksOf(USERS)).toEqual(['/api/admin/users']);
  });

  it('is sixteen addresses at most', () => {
    const asks = Array.from({ length: 20 }, (_, at) => `/api/admin/part-${at}`);

    keepAsks(USERS, asks);

    expect(asksOf(USERS)).toEqual(asks.slice(0, 16));
  });

  it('is only ever an address of the server', () => {
    localStorage.setItem(`kroma.asks:${USERS}`, 'today\nhttps://elsewhere.test/api/x\n/api/users');

    expect(asksOf(USERS)).toEqual(['/api/users']);
  });
});
