import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, preferredAudioIndex } from '@kromatv/core';
import { useHeldSeek } from '@kromatv/core/react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { useClient } from '#mobile/lib/session';
import { useKromaEngine } from '#mobile/player/engine';
import { useSubtitles } from '#mobile/player/use-subtitles.hook';
import { useRoomEngine } from './room/use-room-engine.hook';

/** A title and where it plays from: `localUri` and `offline` are its download. */
export interface PlayedSource {
  item: MediaItem;
  startSec: number;
  localUri?: string;
  offline?: DownloadEntry;
}

// The account's language decides the track a stream opens on (as on the
// television). A download keeps the file's own: its ordinals are the native
// player's business.
function openingAudio({ item, localUri }: PlayedSource, language: string | null | undefined) {
  return localUri ? 0 : (preferredAudioIndex(audioTracksOf(item), language) ?? 0);
}

/** The engine playing `source`, its subtitles, and `subtitle`, the one the
 * server is asked to stream along. In a room, the room drives the engine. */
export function usePlayback(source: PlayedSource) {
  const { item, startSec, localUri, offline } = source;
  const client = useClient();
  const prefs = useLangPrefs();
  const subs = useSubtitles({ client, item, offline, preferredLanguage: prefs.subtitle });
  const subtitle = subs.tracks.find(({ index }) => index === subs.active)?.nativeSource ?? null;
  const audioIndex = openingAudio(source, prefs.audio);
  const engine = useRoomEngine(
    useHeldSeek(useKromaEngine({ client, item, startSec, localUri, audioIndex, subtitle })),
  );
  return { engine, subs, subtitle };
}

export type Playback = ReturnType<typeof usePlayback>;
