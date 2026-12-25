import { type PinStep, turnAfter } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { FIRST_STEP, PIN_STEPS, type PinTask } from '#web/features/accounts/account/pin-task';
import { useSavePin } from '#web/features/accounts/account/use-save-pin.hook';

interface PinProgress {
  step: PinStep;
  attempt: number;
  error: string | null;
}

/** Walks through the codes `task` needs, one step per code, and saves once the
 *  last is in. A code that is refused starts the steps over, and `attempt`
 *  counts the restarts so the field can start empty. */
export function usePinSteps(task: PinTask, onSaved: () => void) {
  const t = useT();
  const first = FIRST_STEP[task];
  const steps = PIN_STEPS[task];
  const [progress, setProgress] = useState<PinProgress>({ step: first, attempt: 0, error: null });
  const { step, attempt, error } = progress;

  const moveTo = (next: PinStep) => setProgress({ step: next, attempt, error: null });
  const restartFrom = (next: PinStep, why: string) =>
    setProgress({ step: next, attempt: attempt + 1, error: why });
  const { busy, save } = useSavePin({ onSaved, onRefused: (why) => restartFrom(first, why) });

  const enter = (code: string) => {
    const turn = turnAfter(step, code);
    if (turn.kind !== 'ask') {
      moveTo(step);
      void save(turn);
    } else if (turn.mismatch) {
      restartFrom(turn.step, t('pin.mismatch'));
    } else {
      moveTo(turn.step);
    }
  };

  const at = steps.indexOf(step.kind);
  return { step: step.kind, at, total: steps.length, attempt, error, busy, enter };
}
