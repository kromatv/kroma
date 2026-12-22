import { useSetupPicks } from '#web/features/setup/setup-picks.component';
import {
  confirmsOnContinue,
  type SetupStart,
  type SetupStep,
  stepAfter,
  stepBefore,
} from '#web/features/setup/setup-steps';
import { useInstallPicks } from '#web/features/setup/use-install-picks.hook';
import { useSetupMemory } from '#web/features/setup/use-setup-memory.hook';

interface SetupPlace {
  step: SetupStep;
  start: SetupStart;
  onStep: (step: SetupStep) => void;
  onStart: (start: SetupStart) => void;
  onLeave: () => void;
}

/** Every way out of the step on screen. Each one tells the server where the
 * owner is, and what they picked installs once no step is left to answer. */
export function useSetupMoves({ step, start, onStep, onStart, onLeave }: SetupPlace) {
  const { picked } = useSetupPicks();
  const install = useInstallPicks();
  const memory = useSetupMemory();

  const go = (to: SetupStep) => {
    void memory.advance(to, start);
    onStep(to);
  };
  const next = () => {
    const to = stepAfter(step, start);
    if (confirmsOnContinue(step, picked.length)) {
      void memory.confirm(step);
    }
    if (to === 'done') {
      install();
    }
    go(to);
  };
  const back = () => go(stepBefore(step, start) ?? step);
  const begin = (chosen: SetupStart) => {
    void memory.advance(step, chosen);
    onStart(chosen);
  };
  const leave = async () => {
    install();
    await memory.end();
    onLeave();
  };

  return { go, next, back, onStart: begin, leave: () => void leave() };
}
