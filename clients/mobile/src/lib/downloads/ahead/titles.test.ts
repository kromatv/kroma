import { KromaApiError } from '@kromatv/client';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { fakeClient, mediaItem, resumeAt } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { titlesAhead } from './titles';

interface Library {
  /** The episodes of each show, in order. */
  shows?: Record<string, number>;
  films?: string[];
  inProgress?: string[];
  listed?: string[];
  watched?: string[];
}

const episode = (show: string, number: number): MediaItem =>
  mediaItem(`${show}${number}`, { kind: 'episode', showId: show, season: 1, episode: number });

const missing = () => Promise.reject(new KromaApiError(404, 'no such title'));

function serverOf({ shows = {}, films = [], inProgress = [], listed = [], watched = [] }: Library) {
  const episodes = Object.entries(shows).flatMap(([show, count]) =>
    Array.from({ length: count }, (_, at) => episode(show, at + 1)),
  );
  const all = [...films.map((id) => mediaItem(id)), ...episodes];
  const byId = (id: string) => all.find((item) => item.id === id);
  return fakeClient({
    playback: {
      continueWatching: async () =>
        inProgress.flatMap((id) => {
          const item = byId(id);
          return item ? [resumeAt(item, 0, null)] : [];
        }),
      myList: async () => ItemId.array().parse(listed),
      watched: async () => ItemId.array().parse(watched),
      following: async (id: string) => {
        const from = byId(id);
        const rest = episodes.filter(({ showId }) => showId === from?.showId);
        return rest.slice(rest.findIndex((one) => one.id === id) + 1);
      },
      upNext: (show: string) => {
        const item = episodes.find(({ showId }) => showId === show);
        return item ? Promise.resolve({ item, resume: false }) : missing();
      },
    },
    media: {
      item: (id: string) => {
        const film = films.includes(id) ? byId(id) : undefined;
        return film ? Promise.resolve(film) : missing();
      },
    },
  });
}

const idsOf = async (library: Library) =>
  (await titlesAhead(serverOf(library))).map((item) => String(item.id));

describe('titlesAhead', () => {
  it('goes across the shows in progress before it goes deeper into any', async () => {
    const ahead = await idsOf({ shows: { a: 4, b: 2 }, inProgress: ['a1', 'b1'] });

    expect(ahead).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'a4']);
  });

  it('puts the list after the near episodes and before the far ones', async () => {
    const ahead = await idsOf({
      shows: { a: 5, z: 2 },
      films: ['film', 'wish'],
      inProgress: ['film', 'a1'],
      listed: ['wish', 'z'],
    });

    expect(ahead).toEqual(['film', 'a1', 'a2', 'a3', 'wish', 'z1', 'z2', 'a4', 'a5']);
  });

  it('names each title once', async () => {
    const ahead = await idsOf({ shows: { a: 2 }, inProgress: ['a1'], listed: ['a'] });

    expect(ahead).toEqual(['a1', 'a2']);
  });

  it('leaves out what was watched, but not what is being watched again', async () => {
    const ahead = await idsOf({
      shows: { a: 3 },
      films: ['old'],
      inProgress: ['a1'],
      listed: ['old'],
      watched: ['a1', 'a2', 'old'],
    });

    expect(ahead).toEqual(['a1', 'a3']);
  });

  it('passes over a listed title the library no longer has', async () => {
    const ahead = await idsOf({ films: ['wish'], listed: ['gone', 'wish'] });

    expect(ahead).toEqual(['wish']);
  });

  it('says nothing at all when the server fails to answer for one title', async () => {
    const client = serverOf({ films: ['wish'], listed: ['wish'] });
    client.media.item = () => Promise.reject(new KromaApiError(502, 'down'));

    await expect(titlesAhead(client)).rejects.toMatchObject({ status: 502 });
  });
});
