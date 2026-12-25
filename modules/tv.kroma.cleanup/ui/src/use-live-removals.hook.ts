import { type Removal, useRemovals } from './api.gen';
import { isUnderWay } from './removal-text';
import { usePoll } from './use-poll.hook';

/** The removals, followed while one is under way. */
export function useLiveRemovals(): readonly Removal[] {
  const removals = useRemovals();
  usePoll(removals.some(isUnderWay) ? '/removals' : null);
  return removals;
}
