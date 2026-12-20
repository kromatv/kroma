import { type Notification, NotificationId } from '@kromatv/client/notifications';
import { describe, expect, it } from 'vitest';
import { pathDestination } from '#mobile/lib/admin-routes';
import { notificationPath } from './route';

const SERVER = 'https://media.example';
const MODULE_PAGES = new Set(['downloads']);

function row(over: Partial<Notification>): Notification {
  return {
    id: NotificationId.parse('n1'),
    category: 'system',
    event: 'custom',
    title: 'T',
    body: 'B',
    actions: [],
    read: false,
    resolved: false,
    count: 1,
    createdAt: 0,
    ...over,
  };
}

function screenOf(over: Partial<Notification>): string | undefined {
  const path = notificationPath(row(over));
  const destination = path === undefined ? undefined : pathDestination(path, SERVER, MODULE_PAGES);
  return destination?.kind === 'screen' ? destination.href : undefined;
}

const approved = {
  requestId: 'req-7',
  kind: 'show',
  tmdbId: 1399,
  status: 'approved',
};

describe('notificationPath', () => {
  it.each<[string, Partial<Notification>, string]>([
    [
      'a request to review',
      {
        event: 'request.submitted',
        subject: { kind: 'request', id: 'req-7' },
        link: '/admin/requests/req-7',
      },
      '/admin/requests/req-7',
    ],
    [
      'a request sent before the queue moved',
      { event: 'request.submitted', link: '/admin/requests' },
      '/admin/monitoring?tab=requests',
    ],
    [
      'a report to settle',
      {
        event: 'report.submitted',
        subject: { kind: 'report', id: 'rep1' },
        link: '/admin/reports',
      },
      '/admin/reports',
    ],
    [
      'a job that failed',
      {
        event: 'system.job.failed',
        subject: { kind: 'job', id: 'library.scan' },
        link: '/admin/jobs',
      },
      '/admin/jobs',
    ],
    ['a disk running low', { event: 'system.disk.low', link: '/admin/storage' }, '/admin/storage'],
    [
      'an account asking to join',
      { event: 'system.join.requested', link: '/admin/users' },
      '/admin/users',
    ],
    [
      'a finished download',
      { subject: { kind: 'tv.kroma.torrents/download', id: 'd1' }, link: '/admin/downloads' },
      '/admin/m/downloads',
    ],
    [
      'a kids profile waiting for its PIN',
      { link: '/account?section=security&pin=set' },
      '/profile-pin?section=security&pin=set',
    ],
    [
      'a new film',
      { event: 'media.added', subject: { kind: 'movie', id: 'm1' }, link: '/movies/m1' },
      '/item/m1',
    ],
    ['a batch of new films', { event: 'media.added', link: '/movies' }, '/films'],
    [
      'new episodes',
      { event: 'media.episode', subject: { kind: 'show', id: 's1' }, link: '/shows/s1' },
      '/show/s1',
    ],
    [
      'a request now available',
      { event: 'request.available', subject: { kind: 'request', id: 'req-7' }, link: '/movies/m1' },
      '/item/m1',
    ],
    [
      'a request approved before its title arrived',
      {
        event: 'request.approved',
        subject: { kind: 'request', id: 'req-7' },
        link: '/requests',
        data: approved,
      },
      '/discover/tv/1399',
    ],
    [
      'an answered report',
      { event: 'report.resolved', subject: { kind: 'episode', id: 'e1' }, link: '/movies/e1' },
      '/item/e1',
    ],
    ['a test', { event: 'system.test', link: '/' }, '/'],
    [
      'a film to watch',
      {
        actions: [{ id: 'play', kind: 'link', label: 'Play', href: '/watch/m1', style: 'primary' }],
      },
      '/player/m1',
    ],
  ])('opens %s on its own screen', (_name, over, screen) => {
    expect(screenOf(over)).toBe(screen);
  });

  it('opens a link stored before its route was renamed', () => {
    expect(screenOf({ link: '/movie/ab12' })).toBe('/item/ab12');
    expect(screenOf({ link: '/series' })).toBe('/series');
  });

  it('keeps the requests page for a request whose facts it cannot read', () => {
    expect(notificationPath(row({ event: 'request.denied', link: '/requests' }))).toBe('/requests');
  });

  it('points nowhere for a notification with no subject, link or link action', () => {
    expect(notificationPath(row({}))).toBeUndefined();
  });
});
