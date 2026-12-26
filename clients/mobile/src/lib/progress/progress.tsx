// The durable half of watch progress: a position is held on disk per account,
// server and title until the server takes it, and replayed when the server
// answers again or at the next launch.

import type { KromaClient } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { refreshPositions } from '@kromatv/client/query';
import {
  belongsTo,
  createProgressQueue,
  type PendingProgress,
  type ProgressAccount,
  type ProgressTarget,
} from '@kromatv/core';
import { onlineManager, type QueryClient, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { replayer } from './replayer';
import { pendingProgressStore } from './store';

const queue = createProgressQueue(pendingProgressStore());

/** A position as a player reads it, before the queue says whose it is and when
 *  it was read. */
export type HeldPosition = Pick<
  PendingProgress,
  'itemId' | 'positionMs' | 'durationMs' | 'reachedEnd'
>;

/** `remember` holds the latest position for a title, replacing anything held
 *  for it; `settle` drops it for a position the server has just taken; `held`
 *  is what a title still holds. The first two are fire-and-forget: a player
 *  must not wait on the disk to keep playing. */
export interface ProgressQueueApi {
  remember: (position: HeldPosition) => void;
  settle: (itemId: ItemId) => void;
  held: (itemId: ItemId) => Promise<PendingProgress | null>;
}

const NOWHERE: ProgressQueueApi = {
  remember: () => undefined,
  settle: () => undefined,
  held: () => Promise.resolve(null),
};

const Ctx = createContext<ProgressQueueApi>(NOWHERE);

/** Outside the provider this holds nothing, so a screen rendered without one
 *  saves exactly as it did before. */
export function useProgressQueue(): ProgressQueueApi {
  return useContext(Ctx);
}

function targetFor(client: KromaClient, queryClient: QueryClient): ProgressTarget {
  return {
    current: (itemId) => client.playback.itemProgress(itemId),
    save: async (itemId, positionMs, durationMs) => {
      await client.playback.save(itemId, positionMs, durationMs);
      void refreshPositions(queryClient, client.baseUrl);
    },
  };
}

function queueFor(account: ProgressAccount | null): ProgressQueueApi {
  if (!account) {
    return NOWHERE;
  }
  return {
    remember: ({ positionMs, durationMs, ...position }) => {
      void queue.remember({
        ...account,
        ...position,
        positionMs: Math.max(0, Math.round(positionMs)),
        durationMs: durationMs && durationMs > 0 ? Math.round(durationMs) : null,
        capturedAt: Date.now(),
      });
    },
    settle: (itemId) => {
      void queue.settle({ ...account, itemId });
    },
    held: async (itemId) => {
      const entries = await queue.pending();
      return entries.find((entry) => entry.itemId === itemId && belongsTo(entry, account)) ?? null;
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
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!client || !account) {
      return undefined;
    }
    const { restart, stop } = replayer(queue, account, targetFor(client, queryClient));
    restart();
    const stopListening = onlineManager.subscribe((reachable) => {
      if (reachable) {
        restart();
      }
    });
    return () => {
      stop();
      stopListening();
    };
  }, [client, account, queryClient]);
}
