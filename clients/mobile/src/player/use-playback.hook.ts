import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf } from '@kromatv/core';
import { useHeldSeek } from '@kromatv/core/react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { useClient } from '#mobile/lib/session';
import { useKromaEngine } from '#mobile/player/engine';
import { useSubtitles } from '#mobile/player/use-subtitles.hook';
import { openingAudio } from '#mobile/lib/chosen-tracks';
import { useRoomEngine } from './room/use-room-engine.hook';
import { useChosenTracks, useKeptPicks, useOpeningLocalAudio } from './use-chosen-tracks.hook';

/** A title and where it plays from: `localUri` and `offline` are its download. */
export interface PlayedSource {
  item: MediaItem;
  startSec: number;
  localUri?: string;
  offline?: DownloadEntry;
}

/** The engine playing `source`, its subtitles, and `subtitle`, the one the
 * server is asked to stream along. In a room, the room drives the engine. A
 * title opens on the tracks the viewer picked in it, else on those of their
 * languages. */
export function usePlayback(source: PlayedSource) {
  const { item, startSec, localUri, offline } = source;
  const client = useClient();
  const prefs = useLangPrefs();
  const chosen = useChosenTracks(item);
  const choice = { item, chosen: chosen.audio, language: prefs.audio };
  const subs = useSubtitles({
    client,
    item,
    offline,
    chosen: chosen.subtitle,
    preferredLanguage: prefs.subtitle,
  });
  const subtitle = subs.tracks.find(({ index }) => index === subs.active)?.nativeSource ?? null;
  const audioIndex = localUri ? 0 : (openingAudio(audioTracksOf(item), choice) ?? 0);
  const engine = useRoomEngine(
    useHeldSeek(useKromaEngine({ client, item, startSec, localUri, audioIndex, subtitle })),
  );
  useOpeningLocalAudio(engine, choice);
  return { ...useKeptPicks(item, { engine, subs }), subtitle };
}

export type Playback = ReturnType<typeof usePlayback>;
