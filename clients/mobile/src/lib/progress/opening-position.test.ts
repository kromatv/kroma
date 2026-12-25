import { ItemId } from '@kromatv/client/media';
import { PendingProgress } from '@kromatv/core';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';
import { openingPosition } from './opening-position';

const HEAT = ItemId.parse('heat');
const NOON = Date.parse('2026-12-25T12:00:00Z');

const saved = (positionMs: number, minutesPastNoon = 0) => ({
  itemId: HEAT,
  positionMs,
  durationMs: null,
  updatedAt: new Date(NOON + minutesPastNoon * 60_000).toISOString(),
});

const unsent = (positionMs: number): PendingProgress => ({
  serverUrl: 'https://kroma.test',
  userId: 'u1',
  itemId: HEAT,
  positionMs,
  durationMs: null,
  reachedEnd: false,
  capturedAt: NOON,
  attempts: 0,
});

interface Phone {
  answer?: unknown;
  kept?: ReturnType<typeof saved>;
  held?: () => Promise<PendingProgress | null>;
}

function phone({ answer, kept, held = () => Promise.resolve(null) }: Phone) {
  const { client, asked } = catalogueClient({ '/progress/heat': answer });
  const queryClient = new QueryClient();
  if (kept) {
    queryClient.setQueryData(client.query.playback.itemProgress(HEAT).queryKey, kept, {
      updatedAt: NOON - 60_000,
    });
  }
  const ask = () => openingPosition({ client, queryClient, held }, HEAT);
  const open = async () => {
    const opening = ask();
    await vi.advanceTimersByTimeAsync(1500);
    return (await opening)?.positionMs;
  };
  return { ask, open, asked };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  onlineManager.setOnline(true);
});

describe('where a title opens', () => {
  it('is where the server says, over what the phone read before', async () => {
    const { open } = phone({ answer: saved(900_000), kept: saved(300_000) });

    expect(await open()).toBe(900_000);
  });

  it('is nowhere for a title never played', async () => {
    const { open } = phone({ answer: null });

    expect(await open()).toBeUndefined();
  });

  it('is where the phone last read it once the server takes too long', async () => {
    const { open } = phone({ answer: deferred<unknown>().promise, kept: saved(300_000) });

    expect(await open()).toBe(300_000);
  });

  it('is where the phone last read it, unasked, with the server out of reach', async () => {
    onlineManager.setOnline(false);
    const { open, asked } = phone({ answer: saved(900_000), kept: saved(300_000) });

    expect(await open()).toBe(300_000);
    expect(asked).toEqual([]);
  });

  it('is known at once with the server out of reach', async () => {
    onlineManager.setOnline(false);
    const { ask } = phone({ kept: saved(300_000) });

    expect(await ask()).toEqual(saved(300_000));
  });

  it('is what the phone could not send yet, over an older answer', async () => {
    const { open } = phone({
      answer: saved(300_000, -10),
      held: () => Promise.resolve(unsent(1_200_000)),
    });

    expect(await open()).toBe(1_200_000);
  });

  it('is where the viewer went on elsewhere, over what the phone could not send', async () => {
    const { open } = phone({
      answer: saved(300_000, 10),
      held: () => Promise.resolve(unsent(60_000)),
    });

    expect(await open()).toBe(300_000);
  });

  it.each([
    { what: 'cannot be read', held: () => Promise.reject(new Error('disk')) },
    { what: 'takes too long to read', held: () => deferred<PendingProgress | null>().promise },
  ])('does not wait for a position that $what', async ({ held }) => {
    const { open } = phone({ answer: saved(300_000), held });

    expect(await open()).toBe(300_000);
  });
});
