import { ShowId } from '@kromatv/client/media';
import { metadata } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { alikeShows } from './alike-shows';

const show = (id: string, ...genres: string[]) => ({
  id: ShowId.parse(id),
  metadata: metadata({ genres }),
});

const DARK = show('dark', 'Mystery', 'Drama');
const ids = (shows: readonly { id: string }[]) => shows.map(({ id }) => id);

describe('the series like another', () => {
  it('are those that share a genre with it, itself left out', () => {
    const shows = [
      DARK,
      show('silo', 'Drama'),
      show('office', 'Comedy'),
      show('lost', 'Mystery'),
      show('severance', 'Mystery', 'Drama'),
    ];

    const alike = alikeShows(shows, DARK);

    expect(ids(alike)).toEqual(['silo', 'lost', 'severance']);
  });

  it('are any others where fewer than three share one', () => {
    const shows = [DARK, show('silo', 'Drama'), show('office', 'Comedy')];

    const alike = alikeShows(shows, DARK);

    expect(ids(alike)).toEqual(['silo', 'office']);
  });

  it('are twelve at most', () => {
    const shows = Array.from({ length: 20 }, (_, at) => show(`s${at}`, 'Drama'));

    const alike = alikeShows(shows, DARK);

    expect(alike).toHaveLength(12);
  });
});
