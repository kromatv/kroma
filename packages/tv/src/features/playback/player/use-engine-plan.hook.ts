import type { MediaItem } from '@kromatv/client/media';
import { canDirectPlay, type DirectPlayVerdict } from '@kromatv/core';
import { useCallback, useMemo, useState } from 'react';
import { detectTvEnv } from '#tv/features/playback/player/detect-tv-env';
import { type EnginePlan, usePlaybackBackend } from '#tv/features/playback/player/playback-backend';
import { useVlcFallback } from '#tv/features/playback/player/use-vlc-fallback.hook';
import type { PlayerFailure } from '#tv/shared/playback/engine';
import { usePlaybackCapabilities } from '#tv/shared/providers/playback-capabilities';
import { type EnginePref, useEnginePref } from '#tv/shared/settings/engine-pref';

const UNPLAYABLE: PlayerFailure = {
  messageKey: 'player.cantPlay',
  hintKey: 'player.cantPlayHint',
};

export interface EngineChoice {
  plan: EnginePlan;
  nativeHls: boolean | undefined;
  pref: EnginePref;
  /** Takes the viewer's engine, over any automatic fallback, for the rest of the title. */
  choose: (pref: EnginePref) => void;
  /** Hands the title to VLC, or answers false where VLC is not the next step. */
  takeVlc: () => boolean;
  verdict: DirectPlayVerdict;
  /** What to tell the viewer if the title cannot play at all. */
  failure: PlayerFailure;
}

/** The engine a title plays on, from this set, the viewer's preference and the VLC
 * fallback. */
export function useEnginePlan(item: MediaItem): EngineChoice {
  const { get: getPref, set: persistPref } = useEnginePref();
  const capabilities = usePlaybackCapabilities();
  const backend = usePlaybackBackend();
  // Tizen routes everything through native AVPlay (surround passthrough); webOS MSE
  // cannot decode AC3/EAC3, so it runs hls.js on the AAC master.
  const [env] = useState(detectTvEnv);
  const [pref, setPref] = useState<EnginePref>(getPref);
  const vlc = useVlcFallback(item, pref, capabilities);
  const plan = backend.planEngine(item, env, vlc.active ? 'vlc' : pref, capabilities);
  // Remux-only server: an undecodable video codec here truly cannot play.
  const verdict = useMemo(() => canDirectPlay(item, capabilities), [item, capabilities]);
  const undecodable = plan.surface === 'video' && !verdict.canDirectPlay;

  const clearVlc = vlc.clear;
  const choose = useCallback(
    (wanted: EnginePref) => {
      persistPref(wanted);
      clearVlc();
      setPref(wanted);
    },
    [persistPref, clearVlc],
  );

  return {
    plan,
    nativeHls: env.nativeHls,
    pref,
    choose,
    takeVlc: vlc.take,
    verdict,
    failure: undecodable ? verdict : UNPLAYABLE,
  };
}
