import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { PIN_STEPS, type PinStep, type PinTask } from '#web/features/accounts/account/pin-task';
import { useSavePin } from '#web/features/accounts/account/use-save-pin.hook';

interface PinProgress {
  at: number;
  attempt: number;
  error: string | null;
}

const FIRST: PinProgress = { at: 0, attempt: 0, error: null };

/** Walks through the codes `task` needs, one step per code, and saves once the
 *  last is in. A code that is refused starts the steps over, and `attempt`
 *  counts the restarts so the field can start empty. */
export function usePinSteps(task: PinTask, onSaved: () => void) {
  const t = useT();
  const steps = PIN_STEPS[task];
  const [{ at, attempt, error }, setProgress] = useState(FIRST);
  const [typed, setTyped] = useState<Partial<Record<PinStep, string>>>({});
  const step = steps[at] ?? 'current';

  const moveTo = (index: number) => setProgress({ at: index, attempt, error: null });
  const restartFrom = (index: number, why: string) =>
    setProgress({ at: index, attempt: attempt + 1, error: why });
  const { busy, save } = useSavePin(task, { onSaved, onRefused: (why) => restartFrom(0, why) });

  const enter = (code: string) => {
    if (step === 'confirm' && code !== typed.new) {
      restartFrom(steps.indexOf('new'), t('account.pinMismatch'));
      return;
    }
    if (at < steps.length - 1) {
      setTyped({ ...typed, [step]: code });
      moveTo(at + 1);
      return;
    }
    moveTo(at);
    void save(code, typed.current);
  };

  return { step, at, total: steps.length, attempt, error, busy, enter };
}
