import type { Translate } from '@kromatv/i18n';
import { type PlayerAudioTrack, type PlayerController, type PlayerSub, useT } from '@kromatv/ui';
import { useCallback, useMemo, useState } from 'react';
import type { ClipEngine } from '#tv/features/playback/player/clip-backend';
import type { ClipPlayback } from '#tv/features/playback/player/use-clip-playback.hook';
import { useSeekGesture } from '#tv/features/playback/player/use-seek-gesture.hook';
import { doNothing, TELEVISION_CONTROLS } from '#tv/features/playback/television-controls';

const NO_STATS = () => ({});

const NO_AUDIO: PlayerAudioTrack[] = [];

const NO_SUBTITLES: PlayerSub[] = [];

const lengthOf = (engine: ClipEngine | null) => engine?.duration() ?? 0;

const placeOf = (engine: ClipEngine | null) => engine?.position();

function useClipSeek({ engineRef, seekTo, cur }: ClipPlayback<ClipEngine>) {
  const duration = useCallback(() => lengthOf(engineRef.current), [engineRef]);
  const gesture = useSeekGesture({ duration, seekTo });
  const scrubPreview = useCallback(
    (abs: number | null) => {
      if (abs != null) {
        gesture.scrub(abs);
      }
    },
    [gesture],
  );
  const skip = (delta: number) => seekTo((placeOf(engineRef.current) ?? cur) + delta);
  return { seekTo, skip, seekPreview: gesture.preview, scrubPreview, scrubCommit: gesture.commit };
}

function useClipRate({ engineRef }: ClipPlayback<ClipEngine>) {
  const [rate, setRate] = useState(1);
  const changeRate = useCallback(
    (next: number) => {
      setRate(next);
      engineRef.current?.setRate(next);
    },
    [engineRef],
  );
  return { rate, setRate: changeRate };
}

const failureOf = ({ failed }: ClipPlayback<ClipEngine>, t: Translate) => ({
  error: failed ? t('player.cantPlay') : null,
  errorHint: failed ? t('player.cantPlayHint') : null,
});

const ONE_PICTURE_ONE_SOUND = {
  surface: 'video',
  audioTracks: NO_AUDIO,
  audioIndex: 0,
  setAudio: doNothing,
  subtitles: NO_SUBTITLES,
  subtitleIndex: null,
  setSubtitle: doNothing,
  audioFilter: 'off',
  setAudioFilter: doNothing,
  audioFilterSupported: false,
  pipActive: false,
  togglePip: doNothing,
  getStats: NO_STATS,
} satisfies Partial<PlayerController>;

/** The shared player's controller over a clip such as a trailer: one picture,
 * one sound, nothing to resume and no session to report. Volume, fullscreen and
 * picture-in-picture belong to the television, so the TV flags hide them. */
export function useTvClipController<E extends ClipEngine>(clip: ClipPlayback<E>): PlayerController {
  const t = useT();
  const seek = useClipSeek(clip);
  const speed = useClipRate(clip);
  const qualities = useMemo(() => [{ id: 'auto', label: t('player.qualityAuto') }], [t]);

  return {
    ...TELEVISION_CONTROLS,
    ...ONE_PICTURE_ONE_SOUND,
    ...failureOf(clip, t),
    ...seek,
    ...speed,
    cur: clip.cur,
    dur: clip.dur,
    bufEnd: clip.bufEnd,
    playing: clip.playing,
    waiting: clip.waiting,
    waitReason: clip.ready ? 'buffering' : 'loading',
    ready: clip.ready,
    endedNonce: clip.endedNonce,
    aspect: clip.aspect,
    togglePlay: clip.togglePlay,
    qualities,
  };
}
