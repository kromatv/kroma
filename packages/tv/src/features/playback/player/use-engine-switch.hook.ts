import { type RefObject, useCallback } from 'react';
import type { EngineChoice } from '#tv/features/playback/player/use-engine-plan.hook';
import type { EngineStateSetters } from '#tv/features/playback/player/use-engine-state.hook';
import type { TvEngine } from '#tv/shared/playback/engine';
import type { EnginePref } from '#tv/shared/settings/engine-pref';

export interface EngineSwitchParts {
  engineRef: RefObject<TvEngine | null>;
  /** Whether the engine has played the title yet. */
  startedRef: RefObject<boolean>;
  choice: EngineChoice;
  setStartSec: (sec: number) => void;
  setError: EngineStateSetters['setError'];
}

/** The two ways a title goes on with another engine, each from where it was: the
 * viewer picks one, or the one that runs gives up. */
export function useEngineSwitch({
  engineRef,
  startedRef,
  choice,
  setStartSec,
  setError,
}: EngineSwitchParts) {
  const { pref, choose, takeVlc, failure } = choice;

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
  const setEngine = useCallback(
    (wanted: EnginePref) => {
      if (wanted === pref) {
        return;
      }
      setStartSec(engineRef.current?.position() ?? 0);
      choose(wanted);
    },
    [pref, setStartSec, choose, engineRef],
  );

  return { giveUp, setEngine };
}
