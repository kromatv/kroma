import {
  capabilities,
  type EngineDecision,
  isKnownFarAway,
  MSE_CAPS,
  masterNeedsAac,
  type PictureQuality,
  type PlayEnv,
  qualityFrame,
  qualityOf,
  SAFARI_CAPS,
  selectEngine,
} from '@kromatv/core';
import { useMemo, useState } from 'react';
import {
  getWebEnginePref,
  setWebEnginePref,
  type WebEnginePref,
} from '#web/features/playback/engine/engine-pref';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function detectWebEnv(server: string): PlayEnv {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const safari =
    /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua) ||
    /iP(ad|hone|od)/i.test(ua);
  return {
    platform: 'web',
    safari,
    runtimeCaps: capabilities(),
    far: isKnownFarAway(server),
  };
}

export interface EngineChoice {
  decision: EngineDecision;
  enginePref: WebEnginePref;
  nativeHls: boolean;
  nativeSource: boolean;
  /** Whether Shaka plays the HLS master. It is the default MSE engine; hls.js only
   * on the explicit `remux` override, and Safari keeps native HLS unless the user
   * picks Shaka. */
  throughShaka: boolean;
  /** Keeps the choice for this device, and forgets a fall back to HLS. */
  pickEngine: (pref: WebEnginePref) => void;
  quality: PictureQuality;
  pickQuality: (quality: PictureQuality) => void;
  /** Plays this title through the HLS master, for a file the element refused. */
  fallBackToHls: () => void;
}

interface Wanted {
  pref: WebEnginePref;
  quality: PictureQuality;
  audioIndex: number;
}

function streamed(item: MovieView, { safari }: PlayEnv, audioIndex: number): EngineDecision {
  const caps = safari ? SAFARI_CAPS : MSE_CAPS;
  return { kind: 'web-mse', aacMaster: masterNeedsAac(item, caps, audioIndex) };
}

function decide(item: MovieView, env: PlayEnv, wanted: Wanted): EngineDecision {
  const { pref, quality, audioIndex } = wanted;
  const maxFrame = qualityFrame(item, quality);
  if (maxFrame) {
    return { ...streamed(item, env, audioIndex), maxFrame };
  }
  if (pref === 'direct') {
    return { kind: 'direct', aacMaster: false };
  }
  return pref === 'auto' ? selectEngine(item, env, audioIndex) : streamed(item, env, audioIndex);
}

function useWebEnv(): PlayEnv {
  const { client } = useWebRuntime();
  const [env] = useState(() => detectWebEnv(client.route.media()));
  return env;
}

/** Picks direct-play against the HLS remux for this browser and the sound at
 * `audioIndex`, honouring the stored per-device override and the direct-play safety
 * net (`fallBackToHls`). */
export function useEngineDecision(item: MovieView, audioIndex: number): EngineChoice {
  const env = useWebEnv();
  const [refusedFile, setRefusedFile] = useState<MovieView['id'] | null>(null);
  const [enginePref, setEnginePref] = useState<WebEnginePref>(getWebEnginePref);
  const [picked, setPicked] = useState<PictureQuality>('auto');
  const quality = qualityOf(item, picked);
  const pref = refusedFile === item.id ? 'remux' : enginePref;
  const decision = useMemo(
    () => decide(item, env, { pref, quality, audioIndex }),
    [item, env, pref, quality, audioIndex],
  );

  const pickEngine = (wanted: WebEnginePref) => {
    setWebEnginePref(wanted);
    setRefusedFile(null);
    setEnginePref(wanted);
  };
  const fallBackToHls = () => setRefusedFile(item.id);

  const nativeHls = env.safari && enginePref !== 'shaka';
  return {
    decision,
    enginePref,
    nativeHls,
    throughShaka: !nativeHls && enginePref !== 'remux',
    nativeSource: decision.kind === 'direct' || nativeHls,
    pickEngine,
    quality,
    pickQuality: setPicked,
    fallBackToHls,
  };
}
