import type { MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient, episode, SERVER } from '#mobile/lib/offline/catalogue.fixture';
import { keepPosition, listPosition, refreshPositions } from './positions';

const NOW = '2026-12-25T20:00:00.000Z';
const HEAT = mediaItem('heat', { durationMs: 6_000_000 });
const DARK = episode('dark', 1, 2);

function phone() {
  const { client } = catalogueClient();
  const queryClient = new QueryClient();
  const { playback } = client.query;
  const read = () => ({
    page: queryClient.getQueryData(playback.itemProgress(HEAT.id).queryKey),
    list: queryClient.getQueryData(playback.progress().queryKey),
    resume: queryClient.getQueryData(playback.continueWatching().queryKey),
  });
  return { reads: { client, queryClient }, playback, queryClient, read };
}

const at = (item: MediaItem, positionMs: number) => ({ item, positionMs, durationMs: null });

const listed = (item: MediaItem, positionMs: number) => ({
  itemId: item.id,
  positionMs,
  durationMs: null,
  updatedAt: NOW,
});

const resumed = (item: MediaItem, positionMs: number) => ({
  ...at(item, positionMs),
  updatedAt: NOW,
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) });
});

describe('the position of a title played on this phone', () => {
  it('is on its page while it plays, and in no list', () => {
    const { reads, read } = phone();

    keepPosition(reads, at(HEAT, 600_000));

    expect(read()).toEqual({
      page: listed(HEAT, 600_000),
      list: undefined,
      resume: undefined,
    });
  });

  it('comes first in every list, in place of the one it had', () => {
    const { reads, playback, queryClient, read } = phone();
    queryClient.setQueryData(playback.progress().queryKey, [listed(DARK, 1), listed(HEAT, 2)]);
    queryClient.setQueryData(playback.continueWatching().queryKey, [
      resumed(DARK, 1),
      resumed(HEAT, 2),
    ]);

    listPosition(reads, at(HEAT, 600_000));

    expect(read()).toEqual({
      page: listed(HEAT, 600_000),
      list: [listed(HEAT, 600_000), listed(DARK, 1)],
      resume: [resumed(HEAT, 600_000), resumed(DARK, 1)],
    });
  });

  it('starts the lists of a phone that read none', () => {
    const { reads, read } = phone();

    listPosition(reads, at(HEAT, 600_000));

    expect(read()).toMatchObject({
      list: [{ itemId: HEAT.id }],
      resume: [{ item: { id: HEAT.id } }],
    });
  });

  it.each([
    { what: 'barely begun', positionMs: 10_000 },
    { what: 'over', positionMs: 5_990_000 },
  ])('leaves what there is to resume once the title is $what', ({ positionMs }) => {
    const { reads, playback, queryClient, read } = phone();
    queryClient.setQueryData(playback.continueWatching().queryKey, [resumed(HEAT, 600_000)]);

    listPosition(reads, at(HEAT, positionMs));

    expect(read().resume).toEqual([]);
    expect(read().list).toEqual([listed(HEAT, positionMs)]);
  });

  it('takes the place of the episode of the same series to resume, and of no film', () => {
    const { reads, playback, queryClient, read } = phone();
    const film = resumed(mediaItem('ronin'), 1);
    queryClient.setQueryData(playback.continueWatching().queryKey, [
      film,
      resumed(episode('dark', 1, 1), 1),
      resumed(episode('office', 1, 1), 1),
    ]);

    listPosition(reads, at(DARK, 600_000));
    listPosition(reads, at(HEAT, 600_000));

    expect(read().resume?.map(({ item }) => item.id)).toEqual([
      'heat',
      'dark-s1e2',
      'ronin',
      'office-s1e1',
    ]);
  });
});

describe('a position the server has just taken', () => {
  it('sends every read it changes back to the server', async () => {
    const { reads, playback, queryClient } = phone();
    listPosition(reads, at(HEAT, 600_000));
    queryClient.setQueryData(playback.watched().queryKey, []);
    queryClient.setQueryData(playback.forYou().queryKey, []);

    await refreshPositions(queryClient, SERVER);

    const isStale = (read: { queryKey: readonly unknown[] }) =>
      queryClient.getQueryState(read.queryKey)?.isInvalidated;
    expect(isStale(playback.itemProgress(HEAT.id))).toBe(true);
    expect(isStale(playback.progress())).toBe(true);
    expect(isStale(playback.continueWatching())).toBe(true);
    expect(isStale(playback.watched())).toBe(true);
    expect(isStale(playback.forYou())).toBe(false);
  });
});
