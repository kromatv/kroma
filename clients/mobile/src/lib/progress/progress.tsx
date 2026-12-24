// The durable half of watch progress: a position the server refused is held on
// disk per account, server and title, and replayed when the link comes back or
// at the next launch. Live playback sessions stay in `player/heartbeat`.

import type { KromaClient } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { createProgressQueue, type ProgressAccount, type ProgressTarget } from '@kromatv/core';
import * as Network from 'expo-network';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { replayer } from './replayer';
import { pendingProgressStore } from './store';

const queue = createProgressQueue(pendingProgressStore());

/** `remember` holds the latest position for a title, replacing anything held
 *  for it; `settle` drops it for a position the server has just taken. Both are
 *  fire-and-forget: a player must not wait on the disk to keep playing. */
export interface ProgressQueueApi {
  remember(
    itemId: ItemId,
    positionMs: number,
    durationMs: number | null,
    reachedEnd: boolean,
  ): void;
  settle: (itemId: ItemId) => void;
}

const NOWHERE: ProgressQueueApi = { remember: () => undefined, settle: () => undefined };

const Ctx = createContext<ProgressQueueApi>(NOWHERE);

/** Outside the provider this holds nothing, so a screen rendered without one
 *  saves exactly as it did before. */
export function useProgressQueue(): ProgressQueueApi {
  return useContext(Ctx);
}

function targetFor(client: KromaClient): ProgressTarget {
  return {
    current: (itemId) => client.playback.itemProgress(itemId),
    save: (itemId, positionMs, durationMs) => client.playback.save(itemId, positionMs, durationMs),
  };
}

function queueFor(account: ProgressAccount | null): ProgressQueueApi {
  if (!account) {
    return NOWHERE;
  }
  return {
    remember: (itemId, positionMs, durationMs, reachedEnd) => {
      void queue.remember({
        ...account,
        itemId,
        positionMs: Math.max(0, Math.round(positionMs)),
        durationMs: durationMs && durationMs > 0 ? Math.round(durationMs) : null,
        reachedEnd,
        capturedAt: Date.now(),
      });
    },
    settle: (itemId) => {
      void queue.settle({ ...account, itemId });
    },
  };
}

export function ProgressQueueProvider({
  client,
  userId,
  children,
}: Readonly<{
  client: KromaClient | null;
  userId: string | null;
  children: ReactNode;
}>) {
  const serverUrl = client?.baseUrl;
  const account = useMemo(
    () => (serverUrl && userId ? { serverUrl, userId } : null),
    [serverUrl, userId],
  );
  const api = useMemo(() => queueFor(account), [account]);

  useReplay(client, account);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

function useReplay(client: KromaClient | null, account: ProgressAccount | null) {
  useEffect(() => {
    if (!client || !account) {
      return undefined;
    }
    const { restart, stop } = replayer(queue, account, targetFor(client));
    restart();
    const listener = Network.addNetworkStateListener(({ isConnected }) => {
      if (isConnected) {
        restart();
      }
    });
    return () => {
      stop();
      listener.remove();
    };
  }, [client, account]);
}
