import type { MediaItem } from '@kromatv/client/media';
import {
  canDirectPlay,
  capabilitiesUnder,
  type DirectPlayVerdict,
  type PictureQuality,
  type PlaybackCapabilities,
  qualityOf,
} from '@kromatv/core';
import { useMemo, useState } from 'react';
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
  /** What this set takes, held to the quality the viewer picked. */
  capabilities: PlaybackCapabilities;
  quality: PictureQuality;
  pickQuality: (quality: PictureQuality) => void;
  /** Hands the title to VLC, or answers false where VLC is not the next step. */
  takeVlc: () => boolean;
  verdict: DirectPlayVerdict;
  /** What to tell the viewer if the title cannot play at all. */
  failure: PlayerFailure;
}

function usePickedPicture(item: MediaItem, decoders: PlaybackCapabilities) {
  const [picked, setPicked] = useState<PictureQuality>('auto');
  const quality = qualityOf(item, picked);
  const capabilities = useMemo(
    () => capabilitiesUnder(decoders, item, quality),
    [decoders, item, quality],
  );
  return { quality, pickQuality: setPicked, capabilities };
}

/** The engine a title plays on, from this set, the viewer's preference and the VLC
 * fallback. */
export function useEnginePlan(item: MediaItem): EngineChoice {
  const { get: getPref, set: persistPref } = useEnginePref();
  const decoders = usePlaybackCapabilities();
  const backend = usePlaybackBackend();
  // Tizen plays everything through AVPlay; webOS cannot decode AC3 through MSE and takes the AAC
  // master.
  const [env] = useState(detectTvEnv);
  const [pref, setPref] = useState<EnginePref>(getPref);
  const vlc = useVlcFallback(item, pref, decoders);
  const { capabilities, ...picture } = usePickedPicture(item, decoders);
  const plan = backend.planEngine(item, env, vlc.active ? 'vlc' : pref, capabilities);
  // The server only remuxes, so a video codec this device lacks cannot play.
  const verdict = canDirectPlay(item, decoders);
  const undecodable = plan.surface === 'video' && !verdict.canDirectPlay;

  const clearVlc = vlc.clear;
  const choose = (wanted: EnginePref) => {
    persistPref(wanted);
    clearVlc();
    setPref(wanted);
  };

  return {
    plan,
    nativeHls: env.nativeHls,
    pref,
    choose,
    capabilities,
    ...picture,
    takeVlc: vlc.take,
    verdict,
    failure: undecodable ? verdict : UNPLAYABLE,
  };
}
