import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { ClipBackend, ClipEngine } from '#tv/features/playback/player/clip-backend';
import { CLIP_START, type ClipState, clipListeners } from '#tv/features/playback/player/clip-state';
import { seekTarget, togglePaused } from '#tv/features/playback/player/transport-moves';

export interface ClipPlayback<E extends ClipEngine> extends ClipState {
  engineRef: RefObject<E | null>;
  surfaceNonce: number;
  attachVideo: (video: HTMLVideoElement | null) => void;
  togglePlay: () => void;
  seekTo: (sec: number) => void;
}

/** Plays `url` through the backend's clip engine from its start, and starts it
 * the first time the engine is ready. A null `url` holds the clip waiting with no
 * engine at all, which is how a trailer the server is still fetching looks. */
export function useClipPlayback<E extends ClipEngine>(
  backend: ClipBackend<E>,
  url: string | null,
): ClipPlayback<E> {
  const engineRef = useRef<E | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [state, setState] = useState(CLIP_START);
  const [surfaceNonce, setSurfaceNonce] = useState(0);

  useEffect(() => {
    if (!url) {
      return undefined;
    }
    const listeners = {
      ...clipListeners(setState, () => engineRef.current?.play()),
      onSurfaceChange: () => setSurfaceNonce((n) => n + 1),
    };
    const engine = backend.createClipEngine({ url, video, listeners });
    engineRef.current = engine;
    return () => {
      engineRef.current = null;
      engine?.destroy();
    };
  }, [backend, url, video]);

  const togglePlay = useCallback(() => togglePaused(engineRef.current), []);

  const seekTo = useCallback((sec: number) => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    const cur = seekTarget(engine.duration(), sec);
    setState((s) => ({ ...s, cur }));
    engine.seekTo(cur);
  }, []);

  return { ...state, engineRef, surfaceNonce, attachVideo: setVideo, togglePlay, seekTo };
}
