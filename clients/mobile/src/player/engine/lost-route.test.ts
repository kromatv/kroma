// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ITEM,
  cleanupEngineFixture,
  player,
  playFor,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';

const RELAY = 'http://kroma.test';
const DIRECT = 'https://81.2.69.160';
const asked = vi.fn();

beforeEach(() => {
  resetEngineFixture();
  asked.mockClear();
  vi.stubGlobal('fetch', async (url: string) => {
    asked(url);
    if (new URL(url).origin !== RELAY) {
      throw new TypeError('Failed to fetch');
    }
    return { ok: true, url, json: async () => ({ status: 'ok' }) };
  });
});
afterEach(cleanupEngineFixture);

async function watching(localUri?: string) {
  const client: KromaClient = fakeClient({
    media: { streamUrl: () => `${client.route.media()}/film`, artwork: { resolve: () => null } },
  });
  const { route } = client;
  route.useDirect(DIRECT);
  renderHook(() => useFixtureEngine(client, ITEM, 0, localUri));
  await waitFor(() => expect(player().replaceAsync).toHaveBeenCalledTimes(1));
  await reachReady();
  await playFor(30);
  return route;
}

const openedAt = (uri: string) =>
  waitFor(() =>
    expect(player().replaceAsync).toHaveBeenLastCalledWith(expect.objectContaining({ uri })),
  );

describe('a title whose address is lost', () => {
  it('is opened again at the address in use and goes on from where it stood', async () => {
    const route = await watching();
    player().playing = false;
    Object.assign(player(), { status: 'loading' });
    player().play.mockClear();

    act(() => route.drop());
    await openedAt(`${RELAY}/film`);
    await reachReady();

    expect(player().currentTime).toBe(30);
    expect(player().play).toHaveBeenCalled();
  });

  it('stays paused when the viewer had paused it', async () => {
    const route = await watching();
    player().playing = false;
    Object.assign(player(), { status: 'readyToPlay' });
    player().play.mockClear();

    act(() => route.drop());
    await openedAt(`${RELAY}/film`);
    await reachReady();

    expect(player().play).not.toHaveBeenCalled();
  });

  it('does not matter to a download', async () => {
    const route = await watching('file:///film.mp4');

    act(() => route.drop());

    expect(asked).not.toHaveBeenCalled();
  });
});
