import {
  capabilities,
  type EngineDecision,
  isKnownFarAway,
  MSE_CAPS,
  masterNeedsAac,
  type PlayEnv,
  SAFARI_CAPS,
  selectEngine,
} from '@kromatv/core';
import { useCallback, useMemo, useState } from 'react';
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
  /** Plays this title through the HLS master, for a file the element refused. */
  fallBackToHls: () => void;
}

function decide(item: MovieView, env: PlayEnv, pref: WebEnginePref): EngineDecision {
  if (pref === 'direct') {
    return { kind: 'direct', aacMaster: false };
  }
  if (pref === 'auto') {
    return selectEngine(item, env);
  }
  const caps = env.safari ? SAFARI_CAPS : MSE_CAPS;
  return { kind: 'web-mse', aacMaster: masterNeedsAac(item, caps) };
}

/** Picks direct-play against the HLS remux for this browser, honouring the
 * stored per-device override and the direct-play safety net (`fallBackToHls`). */
export function useEngineDecision(item: MovieView): EngineChoice {
  const { client } = useWebRuntime();
  const [env] = useState(() => detectWebEnv(client.route.media()));
  const [refusedFile, setRefusedFile] = useState<MovieView['id'] | null>(null);
  const [enginePref, setEnginePref] = useState<WebEnginePref>(getWebEnginePref);
  const forceHls = refusedFile === item.id;
  const decision = useMemo(
    () => decide(item, env, forceHls ? 'remux' : enginePref),
    [item, env, forceHls, enginePref],
  );

  const pickEngine = useCallback((pref: WebEnginePref) => {
    setWebEnginePref(pref);
    setRefusedFile(null);
    setEnginePref(pref);
  }, []);
  const fallBackToHls = useCallback(() => setRefusedFile(item.id), [item.id]);

  const nativeHls = env.safari && enginePref !== 'shaka';
  return {
    decision,
    enginePref,
    nativeHls,
    throughShaka: !nativeHls && enginePref !== 'remux',
    nativeSource: decision.kind === 'direct' || nativeHls,
    pickEngine,
    fallBackToHls,
  };
}
