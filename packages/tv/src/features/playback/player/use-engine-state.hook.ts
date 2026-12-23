import type { MediaItem } from '@kromatv/client/media';
import { type Dispatch, type SetStateAction, useState } from 'react';
import type { PlayerFailure } from '#tv/shared/playback/engine';

/** What the player knows from its engine's reports. */
export interface EngineState {
  error: PlayerFailure | null;
  ready: boolean;
  playing: boolean;
  waiting: boolean;
  cur: number;
  dur: number;
  bufEnd: number | null;
  /** The ratio an engine read off its own decoder, which wins over the catalog's
   *  dimensions: those are anamorphic-uncorrected. */
  decodedAspect: number | undefined;
  audioFilterSupported: boolean;
  rateSupported: boolean;
  /** Moves with each buffering report, which tells a slow load from a dead one. */
  loadBeat: number;
  endedNonce: number;
  /** Moves when the engine replaces its player, which a ref would not show. */
  surfaceNonce: number;
}

type Setter<Key extends keyof EngineState> = Dispatch<SetStateAction<EngineState[Key]>>;

export interface EngineStateSetters {
  setError: Setter<'error'>;
  setReady: Setter<'ready'>;
  setPlaying: Setter<'playing'>;
  setWaiting: Setter<'waiting'>;
  setCur: Setter<'cur'>;
  setDur: Setter<'dur'>;
  setBufEnd: Setter<'bufEnd'>;
  setDecodedAspect: Setter<'decodedAspect'>;
  setAudioFilterSupported: Setter<'audioFilterSupported'>;
  setRateSupported: Setter<'rateSupported'>;
  setLoadBeat: Setter<'loadBeat'>;
  setEndedNonce: Setter<'endedNonce'>;
  setSurfaceNonce: Setter<'surfaceNonce'>;
}

function useTransportState(item: MediaItem) {
  const [error, setError] = useState<PlayerFailure | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(item.durationMs ? item.durationMs / 1000 : 0);
  const [bufEnd, setBufEnd] = useState<number | null>(null);
  const set = { setError, setReady, setPlaying, setWaiting, setCur, setDur, setBufEnd };
  return { state: { error, ready, playing, waiting, cur, dur, bufEnd }, set };
}

function useOutputState() {
  const [decodedAspect, setDecodedAspect] = useState<number | undefined>(undefined);
  // Optimistic: an engine can only learn it has no DSP on the first real attempt.
  const [audioFilterSupported, setAudioFilterSupported] = useState(true);
  const [rateSupported, setRateSupported] = useState(false);
  const [loadBeat, setLoadBeat] = useState(0);
  const [endedNonce, setEndedNonce] = useState(0);
  const [surfaceNonce, setSurfaceNonce] = useState(0);
  const set = {
    setDecodedAspect,
    setAudioFilterSupported,
    setRateSupported,
    setLoadBeat,
    setEndedNonce,
    setSurfaceNonce,
  };
  const state = {
    decodedAspect,
    audioFilterSupported,
    rateSupported,
    loadBeat,
    endedNonce,
    surfaceNonce,
  };
  return { state, set };
}

/** The state an engine writes, and the setters to write it with, which never change. */
export function useEngineState(item: MediaItem): { state: EngineState; set: EngineStateSetters } {
  const transport = useTransportState(item);
  const output = useOutputState();
  const [set] = useState(() => ({ ...transport.set, ...output.set }));
  return { state: { ...transport.state, ...output.state }, set };
}
