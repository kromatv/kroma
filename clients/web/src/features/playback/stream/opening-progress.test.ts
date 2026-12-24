import type { KromaClient } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { createQueryClient } from '@kromatv/client/query';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  askOpeningProgress,
  openingProgress,
} from '#web/features/playback/stream/opening-progress';

const FILM = { itemId: ItemId.parse('m1'), viewer: UserId.parse('ana') };

const answers = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();
let client: KromaClient;

beforeEach(() => {
  answers.mockReset();
  answers.mockImplementation(async () => Response.json(null));
  client = createQueryClient({ baseUrl: 'https://home.test', fetch: answers });
});

it('gives the answer asked for ahead to everyone who opens the film with it', async () => {
  askOpeningProgress(client, FILM);

  const both = await Promise.all([openingProgress(client, FILM), openingProgress(client, FILM)]);

  expect(both).toEqual([null, null]);
  expect(answers).toHaveBeenCalledTimes(1);
});

it('asks again for the next opening of the same film', async () => {
  askOpeningProgress(client, FILM);
  await openingProgress(client, FILM);

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('keeps a newer answer that was asked for while the first was in use', async () => {
  askOpeningProgress(client, FILM);
  const first = openingProgress(client, FILM);
  askOpeningProgress(client, FILM);
  await first;

  await openingProgress(client, FILM);

  expect(answers).toHaveBeenCalledTimes(2);
});

it.each([
  ['another film', { ...FILM, itemId: ItemId.parse('m2') }],
  ['another viewer', { ...FILM, viewer: UserId.parse('ben') }],
])('never gives it to %s', async (_name, viewing) => {
  askOpeningProgress(client, FILM);

  await openingProgress(client, viewing);

  expect(answers).toHaveBeenCalledTimes(2);
});

it('leaves a failure to whoever opens the film', async () => {
  answers.mockRejectedValue(new TypeError('offline'));
  askOpeningProgress(client, FILM);

  await expect(openingProgress(client, FILM)).rejects.toThrow();
});
