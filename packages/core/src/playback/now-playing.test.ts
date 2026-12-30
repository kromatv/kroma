import { fakeClient, mediaItem, metadata } from '@kromatv/client/test';
import { expect, it } from 'vitest';
import { nowPlayingOf } from './now-playing';

const client = fakeClient({
  media: { artwork: { resolve: (url) => (url ? `http://kroma.test${url}` : null) } },
});

it('says the title, the show and the address of the poster', () => {
  const episode = mediaItem('e1', {
    title: 'pilot.mkv',
    showTitle: 'Severance',
    metadata: metadata({ title: 'Good News About Hell', posterUrl: '/api/images/p.webp' }),
  });

  expect(nowPlayingOf(client, episode)).toEqual({
    title: 'Good News About Hell',
    artist: 'Severance',
    artwork: 'http://kroma.test/api/images/p.webp',
  });
});

it('says only the name of a file nothing is known of', () => {
  const film = mediaItem('holidays');

  expect(nowPlayingOf(client, film)).toEqual({ title: 'holidays' });
});
