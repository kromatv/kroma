import { type Cue, cueTextAt } from '@kromatv/core';
import { useCallback } from 'react';
import { type PlaybackClock, useAtPosition } from './running-position.hook';

/** The line to draw, empty between two cues. */
export function useCueLine({ cues, ...clock }: PlaybackClock & { cues: Cue[] }): string {
  const lineAt = useCallback((sec: number) => cueTextAt(cues, sec), [cues]);
  return useAtPosition(clock, cues.length > 0 ? lineAt : null) ?? '';
}
