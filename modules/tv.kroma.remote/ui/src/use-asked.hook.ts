import { useState } from 'react';
import type { PlusOutcome, Problem } from './api.gen';

/** What came of the last thing asked of the licence service: why it was not done, and
 *  `onDone` once one was. */
export function useAsked(onDone: () => void) {
  const [problem, setProblem] = useState<Problem | null>();
  const tell = async (asked: Promise<PlusOutcome | undefined>) => {
    const answered = await asked;
    const refusal = answered ? answered.problem : 'refused';
    setProblem(refusal);
    if (!refusal) {
      onDone();
    }
  };
  return { problem, tell };
}
