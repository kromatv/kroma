import { useState } from 'react';
import { useChanged } from './use-changed.hook';
import { useCountdown } from './use-countdown.hook';

export const RESUME_WINDOW = 6;

const SEEK_JUMP_SEC = 5;

export interface ResumeNotice {
  shown: boolean;
  /** Whole seconds before the prompt leaves on its own, null once it stopped counting. */
  secondsLeft: number | null;
  total: number;
  dismiss: () => void;
  holdOpen: () => void;
}

type Phase = 'waiting' | 'counting' | 'kept' | 'gone';

interface Playhead {
  at?: number;
  cur: number;
}

function hasLanded({ at, cur }: Playhead): boolean {
  return at != null && Math.abs(cur - at) <= SEEK_JUMP_SEC;
}

function useSeekAway({ at, cur, onSeek }: Playhead & { onSeek: () => void }): void {
  const [last, setLast] = useState({ at, cur, landed: hasLanded({ at, cur }) });
  if (last.at === at && last.cur === cur) {
    return;
  }
  const landed = last.at === at && last.landed;
  if (landed && Math.abs(cur - last.cur) > SEEK_JUMP_SEC) {
    onSeek();
  }
  setLast({ at, cur, landed: landed || hasLanded({ at, cur }) });
}

function phaseDue(phase: Phase, now: { started: boolean; secondsLeft: number }): Phase {
  if (phase === 'waiting' && now.started) {
    return 'counting';
  }
  return phase === 'counting' && now.secondsLeft === 0 ? 'gone' : phase;
}

/**
 * `at` is the second playback opened on; pass none where nothing was resumed. The
 * window opens on the first moving picture rather than on the first frame asked
 * for, so a slow stream does not spend it behind a spinner.
 */
export function useResumeNotice(
  opts: Playhead & { playing: boolean; waiting: boolean },
): ResumeNotice {
  const { at, cur, playing, waiting } = opts;
  const [phase, setPhase] = useState<Phase>('waiting');
  const counting = phase === 'counting';
  const shown = counting || phase === 'kept';
  const secondsLeft = useCountdown({ from: RESUME_WINDOW, running: counting });

  useChanged(at, () => setPhase('waiting'));
  const due = phaseDue(phase, { started: at != null && playing && !waiting, secondsLeft });
  if (due !== phase) {
    setPhase(due);
  }
  useSeekAway({
    at,
    cur,
    onSeek: () => {
      if (shown) {
        setPhase('gone');
      }
    },
  });

  return {
    shown,
    secondsLeft: counting ? secondsLeft : null,
    total: RESUME_WINDOW,
    dismiss: () => setPhase('gone'),
    holdOpen: () => setPhase((now) => (now === 'counting' ? 'kept' : now)),
  };
}
