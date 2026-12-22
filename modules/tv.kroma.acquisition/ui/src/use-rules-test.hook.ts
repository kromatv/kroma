import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import type { RulesTestView } from './judgement-schemas';
import { useAttempt } from './use-attempt.hook';

/** Tries a release name against the rules. The last verdict stays in sight
 *  while the next one is worked out, and goes when that fails. */
export function useRulesTest() {
  const acquisition = useAcquisitionApi();
  const [view, setView] = useState<RulesTestView | null>(null);
  const { attempt, ...trying } = useAttempt();
  const run = (name: string, original: string) =>
    attempt(async () => {
      try {
        setView(await acquisition.testRules(name.trim(), original.trim() || null));
      } catch (error) {
        setView(null);
        throw error;
      }
    });
  return { view, run, ...trying };
}
