import type { RefObject } from 'react';
import type { EngineStateSetters } from '#tv/features/playback/player/use-engine-state.hook';
import type { EngineListeners } from '#tv/shared/playback/engine';

const START_SLACK_SEC = 2;

interface EngineRun {
  startSec: number;
  startedRef: RefObject<boolean>;
  play: () => void;
  giveUp: () => void;
}

type Clock = Pick<EngineListeners, 'onTime' | 'onDuration' | 'onBuffered'>;
type Transport = Pick<
  EngineListeners,
  'onPlay' | 'onPause' | 'onWaiting' | 'onPlaying' | 'onEnded' | 'onError' | 'onReady'
>;
type Output = Pick<EngineListeners, 'onAudioFilterUnavailable' | 'onAspect' | 'onSurfaceChange'>;

function clockListeners(set: EngineStateSetters, { startSec, startedRef }: EngineRun): Clock {
  return {
    onTime: (sec) => {
      // The engine can briefly report 0 during the initial open.
      const early = !startedRef.current && sec < startSec - START_SLACK_SEC;
      if (!early) {
        set.setCur(sec);
      }
    },
    onDuration: (sec) => {
      if (sec > 0) {
        set.setDur(sec);
      }
    },
    onBuffered: set.setBufEnd,
  };
}

function transportListeners(set: EngineStateSetters, run: EngineRun): Transport {
  const { startedRef, play, giveUp } = run;
  return {
    onPlay: () => {
      startedRef.current = true;
      set.setPlaying(true);
      set.setWaiting(false);
    },
    onPause: () => set.setPlaying(false),
    onWaiting: () => {
      set.setWaiting(true);
      set.setLoadBeat((beats) => beats + 1);
    },
    onPlaying: () => set.setWaiting(false),
    onEnded: () => set.setEndedNonce((nonce) => nonce + 1),
    onError: giveUp,
    onReady: () => {
      set.setReady(true);
      // Ready means it works: clear a premature watchdog error, whose "codec not
      // supported" toast would otherwise linger over a playing video.
      set.setError(null);
      if (!startedRef.current) {
        play();
      }
    },
  };
}

function outputListeners(set: EngineStateSetters): Output {
  return {
    onAudioFilterUnavailable: () => set.setAudioFilterSupported(false),
    onAspect: (aspect) =>
      set.setDecodedAspect(aspect > 0 && Number.isFinite(aspect) ? aspect : undefined),
    onSurfaceChange: () => set.setSurfaceNonce((nonce) => nonce + 1),
  };
}

/** The listeners of an engine opened at `startSec`: each report goes to the
 * player's state, and the first time the engine is ready it is told to play. */
export function engineListeners(set: EngineStateSetters, run: EngineRun): EngineListeners {
  return {
    ...clockListeners(set, run),
    ...transportListeners(set, run),
    ...outputListeners(set),
  };
}
