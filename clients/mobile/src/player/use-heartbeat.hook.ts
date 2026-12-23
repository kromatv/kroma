// Resume persistence + the admin-visible playback session heartbeat, sharing
// one interval. Progress saves on a coarser cadence than the ping, and again
// on unmount, so a swipe-away never loses more than a few seconds.
//
// Also listens for the admin TERMINATING this session, the same two ways the
// shared service (@kromatv/ui services/playback) does: the `playback.terminate`
// event on the live WS bus, and a 410 on the next ping as fallback.

import { KromaApiError, type KromaClient } from '@kromatv/client';
import { KromaEvents } from '@kromatv/client/events';
import type { ItemId, MediaItem } from '@kromatv/client/media';
import { useStableCallback } from '@kromatv/ui/kit';
import * as Device from 'expo-device';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useProgressQueue } from '#mobile/lib/progress';
import {
  type HeartbeatSnapshot,
  pingOf,
  reachedEnd,
  savedPosition,
  takeBeat,
  type Viewing,
  viewingOf,
} from './heartbeat';

const PING_MS = 10_000;

function deviceLabel(): string {
  return Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android');
}

type Queue = ReturnType<typeof useProgressQueue>;

interface Beating {
  client: KromaClient;
  viewing: Viewing;
  device: string;
  progress: Queue;
  read: () => HeartbeatSnapshot;
  onTerminated: (message: string) => void;
}

function terminate({ viewing, onTerminated }: Beating, message: string): void {
  if (viewing.terminated) {
    return;
  }
  viewing.terminated = true;
  onTerminated(message);
}

function save({ client, viewing: { itemId }, progress, read }: Beating): void {
  const s = read();
  if (s.positionSec <= 0) {
    return;
  }
  const { positionMs, durationMs } = savedPosition(s);
  void client.playback
    .save(itemId, positionMs, durationMs)
    .then(() => progress.settle(itemId))
    .catch(() => progress.remember(itemId, positionMs, durationMs, reachedEnd(s)));
}

function ping(beating: Beating): void {
  const { client, viewing, device, read } = beating;
  if (viewing.terminated) {
    return;
  }
  const s = read();
  if (!takeBeat(viewing, s, Date.now())) {
    return;
  }
  viewing.inFlight = client.playback.ping(pingOf(viewing, s, device)).catch((error: unknown) => {
    // 410 Gone → an admin terminated this session (WS fallback).
    if (error instanceof KromaApiError && error.status === 410) {
      terminate(beating, '');
    }
  });
}

// The prompt channel: the admin's stop arrives as a live event, matched to
// THIS session's id, so the phone halts within a beat rather than at the
// next ping.
function listenForEnd(beating: Beating): () => void {
  const { client, viewing } = beating;
  const events = new KromaEvents(client.baseUrl, {
    token: () => client.sessionToken,
    refresh: () => client.refreshSession(),
    onEvent: (event) => {
      if (event.type === 'playback.terminate' && event.sessionId === viewing.id) {
        terminate(beating, event.message);
      }
    },
  });
  events.connect();
  return () => events.close();
}

function keepBeating(beating: Beating): () => void {
  ping(beating);
  const timer = setInterval(() => {
    ping(beating);
    save(beating);
  }, PING_MS);
  const hangUp = listenForEnd(beating);
  return () => {
    clearInterval(timer);
    hangUp();
    save(beating);
  };
}

function stop(viewing: Viewing | null, client: KromaClient): void {
  if (!viewing?.opened || viewing.terminated) {
    return;
  }
  viewing.opened = false;
  viewing.inFlight = viewing.inFlight
    .then(() => client.playback.stop(viewing.id))
    .catch(() => undefined);
}

export interface Heartbeat {
  client: KromaClient;
  item: MediaItem;
  snapshot: () => HeartbeatSnapshot;
  /** Fired ONCE when an admin terminates this session: the custom message, or
   *  '' for the localized default. The player pauses and shows it. */
  onTerminated?: (message: string) => void;
}

/** Tells the server what plays while the caller is mounted, and keeps the
 * position. */
export function useHeartbeat({ client, item, snapshot, onTerminated }: Heartbeat): void {
  const owner = useId();
  const queue = useProgressQueue();
  const remember = useStableCallback((...held: Parameters<Queue['remember']>) =>
    queue.remember(...held),
  );
  const settle = useStableCallback((itemId: ItemId) => queue.settle(itemId));
  const read = useStableCallback(snapshot);
  const notify = useStableCallback((message: string) => onTerminated?.(message));
  const currentClient = useStableCallback(() => client);
  const [device] = useState(deviceLabel);
  const running = useRef<Viewing | null>(null);

  useEffect(() => {
    const viewing = viewingOf(item.id, running.current, { device, owner });
    running.current = viewing;
    const progress = { remember, settle };
    return keepBeating({ client, viewing, device, progress, read, onTerminated: notify });
  }, [client, item.id, device, owner, remember, settle, read, notify]);

  // Ending the session is the TITLE's lifecycle, not the loop's: a client
  // swapped underneath a running player rebinds the loop above, and stopping
  // here would log a second history row for one viewing.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- item.id is the reset key that ends one title's session, not a value this closure reads.
  useEffect(() => () => stop(running.current, currentClient()), [item.id]);
}
