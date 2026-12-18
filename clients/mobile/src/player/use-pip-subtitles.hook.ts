import type { VideoPlayer } from 'expo-video';
import { useEffect } from 'react';
import { patchPlayer } from './engine/types';
import { type NativeSubtitle, nativeTrack } from './native-subtitle';

export function usePipSubtitles(
  player: VideoPlayer,
  elsewhere: boolean,
  wanted: NativeSubtitle | null,
): void {
  const position = wanted?.position;
  const of = wanted?.of;
  const language = wanted?.language;
  useEffect(() => {
    const shown =
      elsewhere && position !== undefined && of !== undefined
        ? { position, of, language: language ?? null }
        : null;
    const apply = () => {
      patchPlayer(player, { subtitleTrack: nativeTrack(player.availableSubtitleTracks, shown) });
    };
    apply();
    const tracks = player.addListener('availableSubtitleTracksChange', apply);
    const source = player.addListener('sourceLoad', apply);
    return () => {
      tracks.remove();
      source.remove();
    };
  }, [player, elsewhere, position, of, language]);
}
