import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { DirectPlayVerdict, PictureQuality } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useEffect, useRef } from 'react';
import type { EnginePref } from '#tv/shared/settings/engine-pref';
import type { EnginePlan } from '#tv/features/playback/player/playback-backend';
import { renditionFor, type Surface, type TvEngine } from '#tv/shared/playback/engine';
import { loadReport } from '#tv/features/playback/player/load-report';
import { useAudioPick } from '#tv/features/playback/player/use-audio-pick.hook';
import { useBuiltEngine } from '#tv/features/playback/player/use-built-engine.hook';
import { useEnginePlan } from '#tv/features/playback/player/use-engine-plan.hook';
import {
  type EngineState,
  type EngineStateSetters,
  useEngineState,
} from '#tv/features/playback/player/use-engine-state.hook';
import { useEngineSwitch } from '#tv/features/playback/player/use-engine-switch.hook';
import { useLoadWatchdog } from '#tv/features/playback/player/use-load-watchdog.hook';
import { useLostRoute } from '#tv/features/playback/player/use-lost-route.hook';
import { useResolvedStart } from '#tv/features/playback/player/use-resolved-start.hook';
import { useStallGuard } from '#tv/features/playback/player/use-stall-guard.hook';

export interface EngineLifecycle extends Omit<EngineState, 'loadBeat'> {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  engineRef: React.RefObject<TvEngine | null>;
  surface: Surface;
  playbackMode: EnginePlan['playbackMode'];
  deviceLabel: string;
  durationSec: number;
  enginePref: EnginePref;
  setEngine: (p: EnginePref) => void;
  pictureQuality: PictureQuality;
  setPictureQuality: (quality: PictureQuality) => void;
  verdict: DirectPlayVerdict | null;
  setCur: EngineStateSetters['setCur'];
  resumedAt: number | null;
  audioIndex: number;
  setAudio: (index: number) => void;
}

export function useEngineLifecycle(
  client: KromaClient,
  item: MediaItem,
  audioLanguage?: string | null,
): EngineLifecycle {
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<TvEngine | null>(null);
  const startedRef = useRef(false);
  const {
    state: { loadBeat, ...state },
    set,
  } = useEngineState(item);
  const audio = useAudioPick(item, audioLanguage);
  const choice = useEnginePlan(item);
  const { plan, nativeHls, pref, capabilities, quality, verdict, failure } = choice;
  const { startSec, resumedAt, setStartSec } = useResolvedStart(client, item);
  const { surface, playbackMode, deviceLabel } = plan;
  const durationSec = item.durationMs ? item.durationMs / 1000 : 0;

  const { giveUp, setEngine, setPictureQuality } = useEngineSwitch({
    engineRef,
    startedRef,
    choice,
    setStartSec,
    setError: set.setError,
  });

  const failureKey = failure.messageKey;
  useBuiltEngine(
    {
      client,
      item,
      plan,
      nativeHls,
      durationSec,
      startSec,
      failureKey,
      capabilities,
      deviceStore: useDeviceStore(),
      hasKv1: useFlag('kv1'),
      audioIndexRef: audio.indexRef,
      videoRef,
      giveUp,
    },
    { engineRef, startedRef },
    set,
  );

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- audio.nonce is an intentional dep, not read in the body; it carries the pick that landed on the rendition already playing, which AVPlay's direct source has to re-assert.
  useEffect(() => {
    engineRef.current?.setAudioRendition(renditionFor(item, audio.index));
  }, [item, audio.index, audio.nonce]);

  useLoadWatchdog({
    surface,
    loading: !state.ready && state.error === null,
    failureKey,
    loadBeat,
    onSilent: (graceSec) => {
      console.error(loadReport(surface, videoRef.current, graceSec));
      giveUp();
    },
  });

  const stalled = useStallGuard(engineRef, state.ready && state.error === null);
  useLostRoute({ client, engineRef, isActive: state.error === null });

  return {
    ...state,
    // A dead title is not buffering: the stage would spin for ever behind the message.
    waiting: (state.waiting || stalled) && state.error === null,
    setCur: set.setCur,
    videoRef,
    engineRef,
    surface,
    playbackMode,
    deviceLabel,
    durationSec,
    enginePref: pref,
    setEngine,
    pictureQuality: quality,
    setPictureQuality,
    verdict,
    resumedAt,
    audioIndex: audio.index,
    setAudio: audio.pick,
  };
}
