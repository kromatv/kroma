import type { MediaItem } from '@kromatv/client/media';
import type { QueryClient } from '@kromatv/client/query';
import { reportedState } from '@kromatv/core';
import { usePlaybackHeartbeat } from '@kromatv/ui';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { type HeartbeatSnapshot, pingMode, savedPosition } from './heartbeat';
import { useSavedPosition } from './use-saved-position.hook';

export interface Heartbeat {
  client: QueryClient;
  item: MediaItem;
  snapshot: () => HeartbeatSnapshot;
  /** Fired ONCE when an admin terminates this session: the custom message, or
   *  '' for the localized default. The player pauses and shows it. */
  onTerminated?: (message: string) => void;
}

function deviceLabel(): string {
  return Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android');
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
