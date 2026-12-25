import type { KromaClient } from '@kromatv/client';
import type { ItemId, MediaItem } from '@kromatv/client/media';
import { reportedState } from '@kromatv/core';
import { usePlaybackHeartbeat } from '@kromatv/ui';
import { useStableCallback } from '@kromatv/ui/kit';
import * as Device from 'expo-device';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useProgressQueue } from '#mobile/lib/progress';
import { type HeartbeatSnapshot, pingMode, reachedEnd, savedPosition } from './heartbeat';

const SAVE_EVERY_MS = 10_000;

export interface Heartbeat {
  client: KromaClient;
  item: MediaItem;
  snapshot: () => HeartbeatSnapshot;
  /** Fired ONCE when an admin terminates this session: the custom message, or
   *  '' for the localized default. The player pauses and shows it. */
  onTerminated?: (message: string) => void;
}

function deviceLabel(): string {
  return Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android');
}

function useSavedPosition({ client, item, snapshot }: Heartbeat): void {
  const progress = useProgressQueue();
  const save = useStableCallback((server: KromaClient, itemId: ItemId) => {
    const s = snapshot();
    if (s.positionSec <= 0) {
      return;
    }
    const { positionMs, durationMs } = savedPosition(s);
    void server.playback
      .save(itemId, positionMs, durationMs)
      .then(() => progress.settle(itemId))
      .catch(() => progress.remember(itemId, positionMs, durationMs, reachedEnd(s)));
  });
  useEffect(() => {
    const timer = setInterval(() => save(client, item.id), SAVE_EVERY_MS);
    return () => {
      clearInterval(timer);
      save(client, item.id);
    };
  }, [client, item.id, save]);
}

/** Tells the server what plays while the caller is mounted, and keeps the
 * position: on the server, or on this phone while it cannot be reached. */
export function useHeartbeat(heartbeat: Heartbeat): void {
  const { client, item, snapshot, onTerminated } = heartbeat;
  const playing = snapshot();
  usePlaybackHeartbeat({
    client,
    enabled: true,
    itemId: item.id,
    durationMs: savedPosition(playing).durationMs,
    getPosition: () => snapshot().positionSec,
    getState: () => reportedState(snapshot()),
    getAudio: () => playing.audioLang,
    getSubtitle: () => playing.subtitleLang,
    mode: pingMode(playing),
    player: 'Kroma Mobile',
    device: deviceLabel(),
    eventsBaseUrl: client.baseUrl,
    idPrefix: 'mob',
    onTerminated: (message) => onTerminated?.(message),
  });
  useSavedPosition(heartbeat);
}
