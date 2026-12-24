import { type FailureRoute, type RestartBudget, rescueRoute } from '@kromatv/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HlsInstance } from '#web/features/playback/engine/hls-engine';
import type { ShakaPlayerLike } from '#web/features/playback/engine/shaka-engine';
import type { AnchoredStream } from '#web/features/playback/stream/use-anchored-stream.hook';
import { attachMediaSource } from '#web/features/playback/engine/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface MediaSourceOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  item: MovieView;
  stream: AnchoredStream;
  /** How many times a stream that failed may be opened again. */
  restarts: RestartBudget;
  getPosition: () => number;
  setReady: (ready: boolean) => void;
}

export interface MediaSource {
  hlsRef: { current: HlsInstance | null };
  shakaRef: { current: ShakaPlayerLike | null };
  useHls: boolean;
}

function useFailureRoute({
  stream,
  restarts,
  getPosition,
}: Pick<MediaSourceOptions, 'stream' | 'restarts' | 'getPosition'>): () => FailureRoute {
  const { restartAt, refused, fail } = stream;
  return useCallback(
    () =>
      rescueRoute(restarts, {
        restart: () => restartAt(getPosition()),
        renew: (status) => refused(status, getPosition()),
        broken: () => fail('broken'),
      }),
    [restarts, restartAt, getPosition, refused, fail],
  );
}

/** What the engine is attached with, or `null` until the server has answered. */
function useSource(item: MovieView, stream: AnchoredStream) {
  const { decision, nativeHls, enginePref, anchor, audioIndex, bootAnchor, srcReady } = stream;
  return useMemo(() => {
    if (bootAnchor === null || !srcReady) {
      return null;
    }
    // Shaka is the default MSE engine; hls.js only on the explicit `remux`
    // override. Safari keeps native HLS unless the user picks Shaka.
    return {
      item,
      decision,
      useNativeHls: nativeHls,
      useShaka: !nativeHls && enginePref !== 'remux',
      startSec: anchor,
      audioRel: audioIndex,
    };
  }, [item, decision, nativeHls, enginePref, anchor, audioIndex, bootAnchor, srcReady]);
}

/** Points the `<video>` at its stream once the server has answered for it. The
 * chosen audio is muxed into the stream URL, so a language change remounts the
 * element rather than switching renditions in place. */
export function useMediaSource(options: MediaSourceOptions): MediaSource {
  const { videoRef, item, stream, setReady } = options;
  const webRuntime = useWebRuntime();
  const source = useSource(item, stream);
  const routeFailures = useFailureRoute(options);
  const [useHls, setUseHls] = useState(false);
  const hlsRef = useRef<HlsInstance | null>(null);
  const shakaRef = useRef<ShakaPlayerLike | null>(null);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !source) {
      return undefined;
    }
    return attachMediaSource(
      { v, ...source, hlsRef, shakaRef, setUseHls, setReady, ...routeFailures() },
      webRuntime,
    );
  }, [webRuntime, videoRef, source, stream.mounted, setReady, routeFailures]);

  return { hlsRef, shakaRef, useHls };
}
