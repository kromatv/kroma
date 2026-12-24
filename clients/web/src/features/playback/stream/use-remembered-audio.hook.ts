import { refineTrackLang } from '@kromatv/core';
import { useCallback } from 'react';
import type { VideoPlayback } from '#web/features/playback/engine/video-engine';
import { useLangPrefs } from '#web/shared/lib/settings/lang-pref.hook';

/** Switches the sound and keeps its language as the preference, refined by the
 * dub variant its title betrays ('fre' + "VFF …" → 'fr-FR'). A track with no
 * declared language leaves the stored preference alone. */
export function useRememberedAudio({
  setAudio,
  audioTracks,
}: Pick<VideoPlayback, 'setAudio' | 'audioTracks'>): (index: number) => void {
  const { setAudio: remember } = useLangPrefs();
  return useCallback(
    (index: number) => {
      setAudio(index);
      const track = audioTracks.find((candidate) => candidate.index === index);
      const language = refineTrackLang(track?.language, track?.title);
      if (language) {
        remember(language);
      }
    },
    [setAudio, remember, audioTracks],
  );
}
