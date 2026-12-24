import type { KromaClient } from '@kromatv/client';
import type { MediaItem, SubtitleTrack } from '@kromatv/client/media';
import { LANG_OFF } from '@kromatv/core';
import type { PlayerSub, SubtitleGenBundle } from '@kromatv/ui';
import { useCallback, useMemo } from 'react';
import type { SubView } from '#tv/features/playback/player/subtitle-views';
import { useSubtitleSelection } from '#tv/features/playback/player/use-subtitle-selection.hook';
import { useSubtitleGen } from '#tv/features/playback/use-subtitle-gen.hook';
import type { LangPrefs } from '#tv/shared/settings/lang-pref.hook';

export interface TvSubtitles {
  subtitles: PlayerSub[];
  activeIndex: number | null;
  setActive: (index: number | null) => void;
  markFailed: (index: number) => void;
  subtitleGen: SubtitleGenBundle;
}

function playerSub(track: SubView, muxed: readonly SubtitleTrack[]): PlayerSub {
  const { index, language, label, title, url, ai, subId } = track;
  const codec = ai ? 'SRT' : (muxed[index]?.codec ?? 'SUB');
  return { index, language, label, title, codec, url, ai, selectable: Boolean(url), subId };
}

/**
 * TV subtitle state for the shared player: the renderable tracks mapped to
 * {@link PlayerSub}, plus the generation bundle the shared Settings panel
 * consumes. The account's preferred language is applied on open and updated
 * by the picker, so turning on French subtitles here carries to the next title.
 */
export function useTvSubtitles(
  client: KromaClient,
  item: MediaItem,
  { subtitle, setSubtitle }: LangPrefs,
): TvSubtitles {
  const selection = useSubtitleSelection(client, item, subtitle);
  const { rendered, active, pick, drop } = selection;
  const subtitleGen = useSubtitleGen(client, item.id, selection);

  const subtitles = useMemo(
    () => rendered.map((track) => playerSub(track, item.subtitles)),
    [rendered, item.subtitles],
  );

  // A pick is also a preference. Turning subtitles OFF is a real choice, so it
  // is remembered as such; picking a track whose language the file never
  // declared leaves the stored preference alone (there is nothing to store).
  const setActive = useCallback(
    (index: number | null) => {
      pick(index);
      const picked = rendered.find((track) => track.index === index);
      const language = index === null ? LANG_OFF : picked?.language;
      if (language) {
        setSubtitle(language);
      }
    },
    [pick, setSubtitle, rendered],
  );

  return { subtitles, activeIndex: active, setActive, markFailed: drop, subtitleGen };
}
