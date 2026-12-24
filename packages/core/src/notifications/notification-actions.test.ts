import { Notification } from '@kromatv/client/notifications';
import { describe, expect, it } from 'vitest';
import { awaitsAnswer, notificationOffer } from './notification-actions';

const watch = (href: string) => ({
  id: 'watch',
  label: 'Watch',
  kind: 'link',
  href,
  verb: 'watch',
});
const link = (id: string, href: string) => ({ id, label: id, kind: 'link', href });
const api = (id: string) => ({ id, label: id, kind: 'api', href: `/api/x/${id}` });

const row = (over: object) =>
  Notification.parse({
    id: 'n1',
    category: 'media',
    event: 'media.added',
    title: 'New in the library',
    body: 'Alien',
    read: false,
    createdAt: 1,
    ...over,
  });

const drawn = (over: object) => notificationOffer(row(over)).buttons.map(({ id }) => id);

describe('a notification that waits for an answer', () => {
  it('has a button that does something on the server', () => {
    expect(awaitsAnswer(row({ actions: [link('join', '/together/r1'), api('later')] }))).toBe(true);
    expect(awaitsAnswer(row({ actions: [link('review', '/admin/reports')] }))).toBe(false);
  });

  it('waits no more once somebody answered', () => {
    expect(awaitsAnswer(row({ resolved: true, actions: [api('approve')] }))).toBe(false);
  });

  it('keeps every answer, the one that opens what the row opens too', () => {
    const invited = { link: '/together/r1', actions: [link('join', '/together/r1'), api('later')] };

    expect(drawn(invited)).toEqual(['join', 'later']);
  });
});

describe('what a notification plays', () => {
  it.each([
    ['/movies/m1', { kind: 'movie', id: 'm1' }],
    ['/shows/s1', { kind: 'show', id: 's1' }],
    ['/serie/s1', { kind: 'show', id: 's1' }],
  ])('is the title %s is the page of', (href, title) => {
    const { plays, buttons } = notificationOffer(row({ link: href, actions: [watch(href)] }));

    expect(plays).toEqual({ label: 'Watch', title });
    expect(buttons).toEqual([]);
  });

  it.each(['/', '/watch/ab12', '/movies'])('is nothing when its button opens %s', (href) => {
    expect(notificationOffer(row({ link: '/shows/s1', actions: [watch(href)] })).plays).toBeNull();
    expect(drawn({ link: '/shows/s1', actions: [watch(href)] })).toEqual(['watch']);
  });
});

describe('the buttons left to draw', () => {
  it('leaves out one that opens what the row opens', () => {
    const reported = {
      link: '/admin/reports',
      actions: [link('review', '/admin/reports'), link('film', '/movies/m1')],
    };

    expect(drawn(reported)).toEqual(['film']);
  });

  it('is none for a row without actions', () => {
    expect(notificationOffer(row({}))).toEqual({ plays: null, buttons: [] });
  });
});
