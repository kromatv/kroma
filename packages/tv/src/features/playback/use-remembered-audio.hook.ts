import { refineTrackLang } from '@kromatv/core';
import { useCallback } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import type { LangPrefs } from '#tv/shared/settings/lang-pref.hook';

/** Picks an audio track and keeps its language as the account's preference,
 * down to the dub its title gives away: a "VFF" track is kept as `fr-FR`, so
 * the next title does not start on the Quebec dub. */
export function useRememberedAudio(
  { setAudio: pickAudio, audioTracks }: Pick<Playback, 'setAudio' | 'audioTracks'>,
  { setAudio: rememberAudio }: Pick<LangPrefs, 'setAudio'>,
) {
  return useCallback(
    (index: number) => {
      pickAudio(index);
      const track = audioTracks.find((a) => a.index === index);
      const code = refineTrackLang(track?.language, track?.title);
      if (code) {
        rememberAudio(code);
      }
    },
    [pickAudio, rememberAudio, audioTracks],
  );
}
