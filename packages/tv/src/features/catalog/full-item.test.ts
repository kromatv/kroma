// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import type { MediaCard, MediaItem } from '@kromatv/client/media';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const H = vi.hoisted(() => {
  const item = vi.fn();
  const go = vi.fn();
  const itemProgress = vi.fn();
  const client = { hasAuth: false, media: { item }, playback: { itemProgress } };
  return { item, go, itemProgress, client, nav: { goFromHere: go } };
});
vi.mock('#tv/shared/navigation/router', () => ({ useClient: () => H.client, useNav: () => H.nav }));

import { fullItem, useFullItem, usePlayTitle } from './full-item';

const CARD = { id: 'm1', title: 'Dune', kind: 'movie' } as MediaCard;
const DUNE = { ...CARD, files: [{ id: 'f1' }] } as unknown as MediaItem;

beforeEach(() => {
  H.client.hasAuth = false;
  H.item.mockResolvedValue(DUNE);
});

it('hands back an item it already holds without asking the server', async () => {
  const item = await fullItem(H.client as unknown as KromaClient, DUNE);

  expect(item).toBe(DUNE);
  expect(H.item).not.toHaveBeenCalled();
});

it('fetches the item behind a card', async () => {
  const item = await fullItem(H.client as unknown as KromaClient, CARD);

  expect(item).toBe(DUNE);
  expect(H.item).toHaveBeenCalledWith('m1');
});

it('is nothing for a card until its item lands', () => {
  H.item.mockReturnValue(new Promise(() => undefined));

  const { result } = renderHook(() => useFullItem(CARD));

  expect(result.current).toBeNull();
});

it('is the item once it lands', async () => {
  const { result } = renderHook(() => useFullItem(CARD));

  await waitFor(() => expect(result.current).toBe(DUNE));
});

it('is the item it already holds at once', () => {
  const { result } = renderHook(() => useFullItem(DUNE));

  expect(result.current).toBe(DUNE);
});

it('stays nothing when the item cannot be fetched', async () => {
  H.item.mockRejectedValue(new Error('gone'));

  const { result } = renderHook(() => useFullItem(CARD));

  await waitFor(() => expect(H.item).toHaveBeenCalled());
  expect(result.current).toBeNull();
});

it('plays a card once its item has been fetched', async () => {
  const { result } = renderHook(() => usePlayTitle());

  result.current(CARD);

  await waitFor(() => expect(H.go).toHaveBeenCalledWith('player', { item: DUNE }));
});

it('plays a title from where the viewer left it, asked while the item is fetched', async () => {
  H.client.hasAuth = true;
  H.itemProgress.mockResolvedValue({ positionMs: 90_000, durationMs: 360_000 });
  const { result } = renderHook(() => usePlayTitle());

  result.current(CARD);

  expect(H.itemProgress).toHaveBeenCalledWith('m1');
  await waitFor(() => expect(H.go).toHaveBeenCalledWith('player', { item: DUNE, startSec: 90 }));
});

it('plays a title nobody began from its start, which the player need not ask again', async () => {
  H.client.hasAuth = true;
  H.itemProgress.mockResolvedValue(null);
  const { result } = renderHook(() => usePlayTitle());

  result.current(DUNE);

  await waitFor(() => expect(H.go).toHaveBeenCalledWith('player', { item: DUNE, startSec: 0 }));
});

it('opens the player after a tenth of a second when the server has not said where', async () => {
  vi.useFakeTimers();
  H.client.hasAuth = true;
  H.itemProgress.mockReturnValue(new Promise(() => undefined));
  const { result } = renderHook(() => usePlayTitle());

  result.current(DUNE);
  await vi.advanceTimersByTimeAsync(99);
  expect(H.go).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);

  expect(H.go).toHaveBeenCalledWith('player', { item: DUNE });
});

it('opens one player for a Play pressed twice before the server answers', async () => {
  const { result } = renderHook(() => usePlayTitle());

  result.current(CARD);
  result.current(CARD);
  await waitFor(() => expect(H.go).toHaveBeenCalled());
  result.current(CARD);

  await waitFor(() => expect(H.go).toHaveBeenCalledTimes(2));
  expect(H.item).toHaveBeenCalledTimes(2);
});

it('opens no player when the item cannot be fetched', async () => {
  H.item.mockRejectedValue(new Error('gone'));
  const { result } = renderHook(() => usePlayTitle());

  result.current(CARD);
  await new Promise((settle) => setTimeout(settle, 0));

  expect(H.go).not.toHaveBeenCalled();
});
