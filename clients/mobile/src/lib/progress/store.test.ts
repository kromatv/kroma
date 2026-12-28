import { ItemId } from '@kromatv/client/media';
import { expect, it, vi } from 'vitest';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('#mobile/lib/offline/fake-disk.fixture')).fakeFileSystem,
);

const { disk } = await import('#mobile/lib/offline/fake-disk.fixture');
const { pendingProgressStore } = await import('./store');

const HEAT = {
  serverUrl: 'https://kroma.test',
  userId: 'ana',
  itemId: ItemId.parse('heat'),
  positionMs: 600_000,
  durationMs: null,
  reachedEnd: false,
  capturedAt: 1,
  attempts: 0,
};

it('holds nothing on a new phone, then the positions it was given', async () => {
  const store = pendingProgressStore();
  const before = await store.read();

  await store.write([HEAT]);

  expect([before, await store.read()]).toEqual([[], [HEAT]]);
});

it('starts again from nothing when what the phone kept does not read', async () => {
  const store = pendingProgressStore();
  await store.write([HEAT]);

  disk.files.forEach((kept, path) => disk.files.set(path, kept.slice(1)));

  await expect(store.read()).resolves.toEqual([]);
});
