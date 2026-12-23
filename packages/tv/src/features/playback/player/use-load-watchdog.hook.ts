import { useEffect, useEffectEvent } from 'react';
import type { Surface } from '#tv/shared/playback/engine';

const GRACE_MS = 15_000;
const MPV_GRACE_MS = 30_000;

interface Load {
  surface: Surface;
  loading: boolean;
  failureKey: string;
  loadBeat: number;
  onSilent: (graceSec: number) => void;
}

/** Calls `onSilent` once a load has said nothing for as long as its surface may
 * take. libVLC on 10-bit HEVC at a deep resume point routinely takes 20s+ to reach
 * ready, so each `loadBeat` starts the count again. AVPlay is left out: it reports
 * its own prepare errors. */
export function useLoadWatchdog({ surface, loading, failureKey, loadBeat, onSilent }: Load): void {
  const silent = useEffectEvent(onSilent);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- failureKey and loadBeat are intentional deps, not read in the body: each one starts the count again.
  useEffect(() => {
    if (surface === 'avplay' || !loading) {
      return undefined;
    }
    const graceMs = surface === 'mpv' ? MPV_GRACE_MS : GRACE_MS;
    const timer = setTimeout(() => silent(graceMs / 1000), graceMs);
    return () => clearTimeout(timer);
  }, [surface, loading, failureKey, loadBeat]);
}
