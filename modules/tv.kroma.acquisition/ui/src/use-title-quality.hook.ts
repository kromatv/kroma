import type { RequestKind } from '@kromatv/client/requests';
import { goalOf } from './quality-target';
import { useRules, useTitleRules } from './use-rules.hook';

/** The files of one title, and the goal its profile sets them: none while
 *  either is still read. */
export function useTitleQuality(kind: RequestKind, tmdbId: number) {
  const title = useTitleRules(kind, tmdbId);
  const { data: rules, loading } = useRules();
  const profile = rules?.profiles.find(({ id }) => id === title.data?.profileId);
  return {
    title,
    rules,
    goal: goalOf(profile, rules?.formats ?? []),
    loading: title.loading || loading,
  };
}
