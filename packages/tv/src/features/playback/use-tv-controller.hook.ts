import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { pictureBadge } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { type PlayerController, useT } from '@kromatv/ui';
import { useMemo } from 'react';
import {
  type Playback,
  useDirectPlayback,
} from '#tv/features/playback/player/use-direct-playback.hook';
import { TELEVISION_CONTROLS } from '#tv/features/playback/television-controls';
import { useEngineChoice } from '#tv/features/playback/use-engine-choice.hook';
import { useEngineFilter } from '#tv/features/playback/use-engine-filter.hook';
import { useEngineRate } from '#tv/features/playback/use-engine-rate.hook';
import { useRememberedAudio } from '#tv/features/playback/use-remembered-audio.hook';
import type { TvPip } from '#tv/features/playback/use-tv-pip.hook';
import { useTvStats } from '#tv/features/playback/use-tv-stats.hook';
import { type TvSubtitles, useTvSubtitles } from '#tv/features/playback/use-tv-subtitles.hook';
import { useLangPrefs } from '#tv/shared/settings/lang-pref.hook';

export interface TvController {
  controller: PlayerController;
  pb: Playback;
  subtitleGen: TvSubtitles['subtitleGen'];
}

function useQualities({ video }: MediaItem) {
  const t = useT();
  return useMemo(() => {
    const badge = pictureBadge(video);
    const auto = t('player.qualityAuto');
    return [{ id: 'auto', label: badge ? `${auto} · ${badge}` : auto }];
  }, [video, t]);
}

const failureOf = ({ error }: Playback, t: Translate) => ({
  error: error ? t(error.messageKey, error.messageVars) : null,
  errorHint: error?.hintKey ? t(error.hintKey, error.messageVars) : null,
});

const pictureOf = (pb: Playback) => ({
  cur: pb.cur,
  dur: pb.dur,
  bufEnd: pb.bufEnd,
  seekPreview: pb.seekPreview,
  playing: pb.playing,
  waiting: pb.waiting,
  ready: pb.ready,
  endedNonce: pb.endedNonce,
  togglePlay: pb.togglePlay,
  seekTo: pb.seekTo,
  skip: pb.seek,
  scrubPreview: pb.seekScrub,
  scrubCommit: pb.seekScrubCommit,
  surface: pb.surface,
  aspect: pb.aspect,
  setPlaneRect: pb.setPlaneRect,
  rateSupported: pb.rateSupported,
});

const tracksOf = (pb: Playback, subs: TvSubtitles) => ({
  audioTracks: pb.audioTracks,
  audioIndex: pb.audioIndex,
  subtitles: subs.subtitles,
  subtitleIndex: subs.activeIndex,
  setSubtitle: subs.setActive,
  markSubtitleFailed: subs.markFailed,
});

/**
 * Adapts the TV engine + subtitle state into the shared {@link PlayerController}.
 * Volume and fullscreen are no-ops on a TV, so the shared chrome hides them;
 * picture-in-picture is whatever `pip` says.
 */
export function useTvController(
  client: KromaClient,
  item: MediaItem,
  pip: Pick<TvPip, 'active' | 'toggle'>,
): TvController {
  const t = useT();
  const langs = useLangPrefs();
  const pb = useDirectPlayback(client, item, langs.audio);
  const subs = useTvSubtitles(client, item, langs);
  const filter = useEngineFilter(pb, item.id);
  const qualities = useQualities(item);
  const engine = useEngineChoice(pb);
  const setAudio = useRememberedAudio(pb, langs);
  const speed = useEngineRate(pb);
  const getStats = useTvStats(item, pb);

  const controller: PlayerController = {
    ...TELEVISION_CONTROLS,
    ...pictureOf(pb),
    ...failureOf(pb, t),
    ...tracksOf(pb, subs),
    ...speed,
    ...filter,
    ...engine,
    setAudio,
    qualities,
    pipActive: pip.active,
    togglePip: pip.toggle,
    getStats,
  };

  return { controller, pb, subtitleGen: subs.subtitleGen };
}
