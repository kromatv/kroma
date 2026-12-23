import type { KromaClient, SessionStorage } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { PlaybackCapabilities } from '@kromatv/core';
import { storedAudioFilter } from '@kromatv/ui';
import { type RefObject, useEffect, useEffectEvent, useState } from 'react';
import { engineListeners } from '#tv/features/playback/player/engine-listeners';
import {
  type CreateEngineArgs,
  type EnginePlan,
  usePlaybackBackend,
} from '#tv/features/playback/player/playback-backend';
import type { EngineStateSetters } from '#tv/features/playback/player/use-engine-state.hook';
import { renditionFor, type TvEngine } from '#tv/shared/playback/engine';

export interface EngineOrder {
  client: KromaClient;
  item: MediaItem;
  plan: EnginePlan;
  capabilities: PlaybackCapabilities | undefined;
  deviceStore: SessionStorage | null;
  nativeHls: boolean | undefined;
  durationSec: number;
  /** Null while the server is still asked where the viewer left off. */
  startSec: number | null;
  failureKey: string;
  audioIndexRef: RefObject<number>;
  videoRef: RefObject<HTMLVideoElement | null>;
  giveUp: () => void;
}

interface Running {
  engineRef: RefObject<TvEngine | null>;
  startedRef: RefObject<boolean>;
}

interface Opening {
  startSec: number | null;
  calledFor: readonly unknown[];
}

const sameValues = (a: readonly unknown[], b: readonly unknown[]) =>
  a.every((value, at) => Object.is(value, b[at]));

/** Where to open the title: a new object each time something calls for another
 * engine, and then the state of the last one is forgotten. */
function useOpening(order: EngineOrder, set: EngineStateSetters): Opening {
  const { client, item, durationSec, startSec, failureKey, capabilities, deviceStore } = order;
  // Stands in for every backend flag the plan resolved.
  const { rebuildKey } = order.plan;
  const calledFor = [
    client,
    item,
    rebuildKey,
    durationSec,
    startSec,
    failureKey,
    capabilities,
    deviceStore,
  ];
  const [opening, setOpening] = useState<Opening | null>(null);
  if (opening && sameValues(calledFor, opening.calledFor)) {
    return opening;
  }
  const next = { startSec, calledFor };
  setOpening(next);
  set.setReady(false);
  set.setDecodedAspect(undefined);
  if (startSec !== null) {
    set.setCur(startSec);
  }
  return next;
}

function engineArgs(order: EngineOrder): Omit<CreateEngineArgs, 'startSec' | 'listeners'> {
  const { capabilities, plan, client, item, durationSec, nativeHls } = order;
  return {
    capabilities,
    plan,
    client,
    item,
    durationSec,
    rendition: renditionFor(item, order.audioIndexRef.current),
    // Read at build time because AVPlay picks its source from it.
    audioFilter: storedAudioFilter(order.deviceStore),
    dom: { video: order.videoRef.current, nativeHls },
  };
}

/** Builds the engine of a title in `engineRef`, and closes it before the next one
 * is built. An audio switch does not build one: it is asked of the engine. */
export function useBuiltEngine(
  order: EngineOrder,
  { engineRef, startedRef }: Running,
  set: EngineStateSetters,
): void {
  const backend = usePlaybackBackend();
  const opening = useOpening(order, set);
  const argsNow = useEffectEvent(() => engineArgs(order));
  const giveUp = useEffectEvent(() => order.giveUp());

  useEffect(() => {
    const { startSec } = opening;
    startedRef.current = false;
    if (startSec === null) {
      return undefined;
    }
    const play = () => engineRef.current?.play();
    const listeners = engineListeners(set, { startSec, startedRef, play, giveUp: () => giveUp() });
    const engine = backend.createTvEngine({ ...argsNow(), startSec, listeners });
    if (!engine) {
      return undefined;
    } // <video> surface not mounted yet; rebuild next render
    engineRef.current = engine;
    set.setAudioFilterSupported(engine.audioFilterSupported?.() ?? true);
    set.setRateSupported(engine.canChangeRate());
    return () => {
      engineRef.current = null;
      engine.destroy();
    };
  }, [opening, backend, engineRef, startedRef, set]);
}
