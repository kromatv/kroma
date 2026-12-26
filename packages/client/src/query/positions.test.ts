import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { ItemId } from '../api/media';
import { createQueryClient, refreshPositions } from '.';

const SERVER = 'http://kroma.test';
const FILM = ItemId.parse('heat');

describe('a position the server has just taken', () => {
  it('sends every read it changes back to the server, and no other', async () => {
    const { playback } = createQueryClient({ baseUrl: SERVER }).query;
    const elsewhere = createQueryClient({ baseUrl: 'http://other.test' }).query.playback;
    const moved = [
      playback.itemProgress(FILM),
      playback.progress(),
      playback.continueWatching(),
      playback.watched(),
    ];
    const still = [playback.forYou(), elsewhere.progress()];
    const queryClient = new QueryClient();
    [...moved, ...still].forEach(({ queryKey }) => queryClient.setQueryData(queryKey, []));

    await refreshPositions(queryClient, SERVER);

    const isStale = ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryClient.getQueryState(queryKey)?.isInvalidated;
    expect(moved.map(isStale)).toEqual([true, true, true, true]);
    expect(still.map(isStale)).toEqual([false, false]);
  });
});
