import type { NotificationAction } from '@kromatv/client/notifications';
import { describe, expect, it } from 'vitest';
import { type NotificationPointer, notificationLink, subjectRoute } from './notification-link';

const at = (over: NotificationPointer): NotificationPointer => ({
  event: 'media.added',
  actions: [],
  ...over,
});

const action = (kind: NotificationAction['kind'], href: string): NotificationAction => ({
  id: href,
  label: kind,
  kind,
  href,
  style: 'default',
});

const moved = (link: string) => notificationLink(at({ link }));
const same = moved;

describe('notificationLink', () => {
  it('takes the notification own link over an action', () => {
    const one = at({ link: '/movies/abc', actions: [action('link', '/shows/xyz')] });

    expect(notificationLink(one)).toBe('/movies/abc');
  });

  it('falls back to the first link-kind action', () => {
    const one = at({ actions: [action('api', '/api/x'), action('link', '/shows/xyz')] });

    expect(notificationLink(one)).toBe('/shows/xyz');
  });

  it('has no destination when nothing points anywhere', () => {
    expect(notificationLink(at({}))).toBeUndefined();
  });

  it('carries a link this server minted before the rename to where it moved', () => {
    expect(moved('/movie/abc')).toBe('/movies/abc');
    expect(moved('/show/abc')).toBe('/shows/abc');
    expect(moved('/films')).toBe('/movies');
    expect(moved('/series')).toBe('/shows');
    expect(moved('/mylist')).toBe('/my-list');
    expect(moved('/genre/878')).toBe('/genres/878');
    expect(moved('/person/zendaya')).toBe('/people/zendaya');
  });

  it('opens what the row is about rather than the link beside it', () => {
    const one = at({
      subject: { kind: 'show', id: 'shw' },
      link: '/requests',
    });

    expect(notificationLink(one)).toBe('/shows/shw');
  });

  it('keeps the link for a subject kind this client has no screen for', () => {
    const one = at({
      subject: { kind: 'tv.kroma.torrents/torrent', id: 'abc' },
      link: '/downloads',
    });

    expect(notificationLink(one)).toBe('/downloads');
  });

  it('sends the request queue to the monitoring tab it became', () => {
    const one = at({ link: '/admin/requests' });

    expect(notificationLink(one)).toBe('/admin/monitoring?tab=requests');
  });

  it('leaves a request page that still exists alone', () => {
    const one = at({ link: '/admin/requests/req-7' });

    expect(notificationLink(one)).toBe('/admin/requests/req-7');
  });

  it('leaves a path that never moved alone', () => {
    expect(same('/movies/abc')).toBe('/movies/abc');
    expect(same('/watch/abc')).toBe('/watch/abc');
    expect(same('/requests')).toBe('/requests');
    expect(same('/admin/jobs')).toBe('/admin/jobs');
    expect(same('mailto:films')).toBe('mailto:films');
  });

  it('reads a push, which carries a subject and a link but no event', () => {
    expect(notificationLink({ subject: { kind: 'show', id: 'shw' }, link: '/requests' })).toBe(
      '/shows/shw',
    );
    expect(notificationLink({ subject: { kind: 'request', id: 'req-7' }, link: '/requests' })).toBe(
      '/requests',
    );
  });
});

const about = (kind: string, id = 'abc') => ({ kind, id });

describe('subjectRoute', () => {
  it('sends a moderator to the request they have to decide', () => {
    expect(subjectRoute(about('request', 'req-7'), 'request.submitted')).toBe(
      '/admin/requests/req-7',
    );
  });

  it("leaves a requester's row to the link the server resolved the title into", () => {
    expect(subjectRoute(about('request', 'req-7'), 'request.available')).toBeUndefined();
  });

  it('opens an episode on the item page, like any other title', () => {
    expect(subjectRoute(about('episode', 'ep1'), 'media.episode')).toBe('/movies/ep1');
    expect(subjectRoute(about('show', 'shw'), 'media.episode')).toBe('/shows/shw');
    expect(subjectRoute(about('movie', 'm1'), 'media.added')).toBe('/movies/m1');
  });

  it('opens the console page a report or a job is settled on', () => {
    expect(subjectRoute(about('report', 'rep1'), 'report.submitted')).toBe('/admin/reports');
    expect(subjectRoute(about('job', 'library.scan'), 'system.job.failed')).toBe('/admin/jobs');
  });

  it('has no screen for a kind only a module knows', () => {
    expect(subjectRoute(about('tv.kroma.torrents/torrent'), 'custom')).toBeUndefined();
  });
});
