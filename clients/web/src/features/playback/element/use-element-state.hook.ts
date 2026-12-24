import { useEffect, useMemo, useRef, useState } from 'react';
import {
  bindMediaEvents,
  type MediaEventSetters,
} from '#web/features/playback/element/media-events';
import { useKeptLevels } from '#web/features/playback/element/use-kept-levels.hook';

export interface ElementStateOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Names the element on screen: a new value is a new `<video>` to listen to. */
  mounted: string;
  baseSec: number;
  durationMs: number;
  serverDurSec: number;
  /** The wish to play the viewing opens with. */
  autoplay: boolean;
  onPlaying: () => void;
}

export interface ElementState {
  playing: boolean;
  ready: boolean;
  setReady: (ready: boolean) => void;
  cur: number;
  dur: number;
  bufEnd: number;
  volume: number;
  muted: boolean;
  rate: number;
  knownDurationMs: number;
}

function knownDuration(durationMs: number, serverDurSec: number): number {
  return durationMs > 0 ? durationMs : Math.round(Math.max(0, serverDurSec) * 1000);
}

function useClock(knownDurationMs: number) {
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(knownDurationMs / 1000);
  const [bufEnd, setBufEnd] = useState(0);
  const [seenDurationMs, setSeenDurationMs] = useState(knownDurationMs);
  if (seenDurationMs !== knownDurationMs) {
    setSeenDurationMs(knownDurationMs);
    if (knownDurationMs > 0) {
      setDur(knownDurationMs / 1000);
    }
  }
  const setClock = useMemo(() => ({ setCur, setDur, setBufEnd }), []);
  return [{ cur, dur, bufEnd }, setClock] as const;
}

function useLevels() {
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const setLevels = useMemo(() => ({ setVolume, setMuted, setRate }), []);
  return [{ volume, muted, rate }, setLevels] as const;
}

/** The `<video>` as the chrome reads it, positions absolute. The wish to play
 * outlives the element: the next one starts only if this one was not paused. */
export function useElementState(options: ElementStateOptions): ElementState {
  const { videoRef, mounted, baseSec, autoplay, onPlaying } = options;
  const knownDurationMs = knownDuration(options.durationMs, options.serverDurSec);
  const [clock, setClock] = useClock(knownDurationMs);
  const [levels, setLevels] = useLevels();
  const [playing, setPlaying] = useState(autoplay);
  const [ready, setReady] = useState(false);
  const wantPlay = useRef(autoplay);
  useKeptLevels(videoRef, mounted);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    const setters: MediaEventSetters = {
      ...setClock,
      ...setLevels,
      onPlaying,
      setReady,
      setPlaying: (on) => {
        wantPlay.current = on;
        setPlaying(on);
      },
    };
    return v
      ? bindMediaEvents(v, { setters, baseSec, knownDurationMs, autoplay: wantPlay.current })
      : undefined;
  }, [videoRef, mounted, baseSec, knownDurationMs, onPlaying, setClock, setLevels]);

  return { ...clock, ...levels, playing, ready, setReady, knownDurationMs };
}
