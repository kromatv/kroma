import type { KromaClient } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { createQueryClient } from '@kromatv/client/query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  askOpeningProgress,
  openingProgress,
  renewOpeningProgress,
} from '#web/features/playback/stream/opening-progress';

const FILM = { itemId: ItemId.parse('m1'), viewer: UserId.parse('ana') };

const answers = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();
let client: KromaClient;

beforeEach(() => {
  answers.mockReset();
  answers.mockImplementation(async () => Response.json(null));
  client = createQueryClient({ baseUrl: 'https://home.test', fetch: answers });
});

afterEach(() => vi.useRealTimers());

it('gives the answer asked for ahead to everyone who opens the film with it', async () => {
  void askOpeningProgress(client, FILM);

  const both = await Promise.all([openingProgress(client, FILM), openingProgress(client, FILM)]);

  expect(both).toEqual([null, null]);
  expect(answers).toHaveBeenCalledTimes(1);
});

it('asks again for the next opening of the same film', async () => {
  void askOpeningProgress(client, FILM);
  await openingProgress(client, FILM);

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('asks once however often it is asked ahead of the opening', async () => {
  await Promise.all([askOpeningProgress(client, FILM), askOpeningProgress(client, FILM)]);

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(1);
});

it('asks again once the answer is a minute old', async () => {
  vi.useFakeTimers();
  await askOpeningProgress(client, FILM);
  vi.advanceTimersByTime(60_000);

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('has the answer at hand after minutes on a page that renews it', async () => {
  vi.useFakeTimers();
  await askOpeningProgress(client, FILM);
  vi.advanceTimersByTime(45_000);
  await renewOpeningProgress(client, FILM);
  vi.advanceTimersByTime(45_000);

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('never hands an opening what was renewed before the film was played', async () => {
  void askOpeningProgress(client, FILM);
  const renewed = renewOpeningProgress(client, FILM);
  await openingProgress(client, FILM);
  await renewed;

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(3);
});

it('keeps a newer answer that was asked for while the first was in use', async () => {
  const other = { ...FILM, itemId: ItemId.parse('m2') };
  void askOpeningProgress(client, FILM);
  const first = openingProgress(client, FILM);
  void askOpeningProgress(client, other);
  await first;

  await openingProgress(client, other);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('has the answer for each of the films it was asked for ahead', async () => {
  const other = { ...FILM, itemId: ItemId.parse('m2') };
  await askOpeningProgress(client, FILM);
  await askOpeningProgress(client, other);

  await Promise.all([openingProgress(client, FILM), openingProgress(client, other)]);

  expect(answers).toHaveBeenCalledTimes(2);
});

it.each([
  ['another film', { ...FILM, itemId: ItemId.parse('m2') }],
  ['another viewer', { ...FILM, viewer: UserId.parse('ben') }],
])('never gives it to %s', async (_name, viewing) => {
  void askOpeningProgress(client, FILM);

  await openingProgress(client, viewing);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('asks again after a failure', async () => {
  answers.mockRejectedValueOnce(new TypeError('offline'));
  await expect(askOpeningProgress(client, FILM)).rejects.toThrow();

  await expect(openingProgress(client, FILM)).resolves.toBeNull();
});

it('leaves a failure to whoever opens the film', async () => {
  answers.mockRejectedValue(new TypeError('offline'));
  void askOpeningProgress(client, FILM);

  await expect(openingProgress(client, FILM)).rejects.toThrow();
});
