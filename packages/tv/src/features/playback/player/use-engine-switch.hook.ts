import { type RefObject, useCallback } from 'react';
import type { EngineChoice } from '#tv/features/playback/player/use-engine-plan.hook';
import type { EngineStateSetters } from '#tv/features/playback/player/use-engine-state.hook';
import type { TvEngine } from '#tv/shared/playback/engine';

export interface EngineSwitchParts {
  engineRef: RefObject<TvEngine | null>;
  /** Whether the engine has played the title yet. */
  startedRef: RefObject<boolean>;
  choice: EngineChoice;
  setStartSec: (sec: number) => void;
  setError: EngineStateSetters['setError'];
}

interface Change<Value> {
  now: Value;
  change: (wanted: Value) => void;
  reopenHere: () => void;
}

function useChange<Value>({ now, change, reopenHere }: Change<Value>) {
  return useCallback(
    (wanted: Value) => {
      if (wanted !== now) {
        reopenHere();
        change(wanted);
      }
    },
    [now, change, reopenHere],
  );
}

/** The ways a title goes on with another engine, each from where it was: the
 * viewer picks one, or another quality, or the one that runs gives up. */
export function useEngineSwitch({
  engineRef,
  startedRef,
  choice,
  setStartSec,
  setError,
}: EngineSwitchParts) {
  const { pref, choose, quality, pickQuality, takeVlc, failure } = choice;

  // An error of the engine, or the watchdog giving up on one that never errs and never gets ready.
  const giveUp = () => {
    if (!takeVlc()) {
      setError(failure);
      return;
    }
    const engine = engineRef.current;
    if (engine && startedRef.current) {
      setStartSec(engine.position());
    }
  };

  // The new engine opens here, not at 0.
  const reopenHere = useCallback(
    () => setStartSec(engineRef.current?.position() ?? 0),
    [setStartSec, engineRef],
  );
  const setEngine = useChange({ now: pref, change: choose, reopenHere });
  const setPictureQuality = useChange({ now: quality, change: pickQuality, reopenHere });

  return { giveUp, setEngine, setPictureQuality };
}
