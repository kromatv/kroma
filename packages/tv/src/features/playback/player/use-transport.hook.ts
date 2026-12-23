import { type RefObject, useCallback, useState } from 'react';
import type { TvEngine } from '#tv/shared/playback/engine';

const END_MARGIN_SEC = 0.5;

/** The engine and what a transport needs beside it: the catalog's runtime, for a
 * stream whose own is unknown, and the bar's position, moved before the picture. */
export interface TransportParts {
  engineRef: RefObject<TvEngine | null>;
  durationSec: number;
  setCur: (sec: number) => void;
}

function runtimeOf(engine: TvEngine | null): number | undefined {
  const sec = engine?.duration() ?? 0;
  return sec > 0 ? sec : undefined;
}

function toggle(engine: TvEngine | null): void {
  if (engine?.isPaused()) {
    engine.play();
  } else {
    engine?.pause();
  }
}

function within(totalSec: number, absSec: number): number {
  const latest = totalSec > 0 ? totalSec - END_MARGIN_SEC : absSec;
  return Math.max(0, Math.min(latest, absSec));
}

/** What a remote asks of the engine that plays now. Each answer keeps its identity
 * across renders, and does nothing where there is no engine. */
export function useTransport({ engineRef, durationSec, setCur }: TransportParts) {
  const [seekNonce, setSeekNonce] = useState(0);

  const getPosition = useCallback(() => engineRef.current?.position() ?? 0, [engineRef]);

  const runtime = useCallback(
    () => runtimeOf(engineRef.current) ?? durationSec,
    [engineRef, durationSec],
  );

  const togglePlay = useCallback(() => toggle(engineRef.current), [engineRef]);

  const seekTo = useCallback(
    (absSec: number) => {
      const target = within(runtime(), absSec);
      // The gesture drops its preview on commit, so without this the bar snaps back to
      // the old `cur` for a whole HLS re-anchor. Safe: a replaced player's timeUpdates
      // are dropped.
      setCur(target);
      engineRef.current?.seekTo(target);
      setSeekNonce((n) => n + 1);
    },
    [runtime, engineRef, setCur],
  );

  const seek = useCallback((delta: number) => seekTo(getPosition() + delta), [seekTo, getPosition]);

  return { getPosition, runtime, togglePlay, seekTo, seek, seekNonce };
}
