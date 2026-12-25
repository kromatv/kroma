import { describe, expect, it } from 'vitest';
import { notificationWords } from './notification-words';

describe('the words of a notification', () => {
  it('leads with the title it is about, and keeps the heading its event shares as its kind', () => {
    const words = notificationWords({
      event: 'media.episode',
      title: 'New episodes',
      body: 'Shogun, 3 episodes',
    });

    expect(words).toEqual({ kind: 'New episodes', news: 'Shogun, 3 episodes', detail: null });
  });

  it.each(['custom', 'together.invited', 'from.the.future'])(
    'leads with the title of %s and explains it with the body',
    (event) => {
      const words = notificationWords({
        event,
        title: 'Down on Sunday',
        body: 'For half an hour.',
      });

      expect(words).toEqual({ kind: null, news: 'Down on Sunday', detail: 'For half an hour.' });
    },
  );

  it('has only its title when there is no body', () => {
    const words = notificationWords({
      event: 'media.added',
      title: 'New in the library',
      body: '',
    });

    expect(words).toEqual({ kind: null, news: 'New in the library', detail: null });
  });
});
