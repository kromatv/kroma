import type { RequestKind } from '@kromatv/client/requests';
import { goalOf } from './quality-target';
import { useRules, useTitleRules } from './use-rules.hook';

/** The files of one title, and the goal its profile sets them: none while
 *  either is still read. `failed` and `reload` are for the two reads. */
export function useTitleQuality(kind: RequestKind, tmdbId: number) {
  const title = useTitleRules(kind, tmdbId);
  const { data: rules, ...asked } = useRules();
  const profile = rules?.profiles.find(({ id }) => id === title.data?.profileId);
  return {
    title,
    rules,
    failed: title.failed || asked.failed,
    error: title.error ?? asked.error,
    goal: goalOf(profile, rules?.formats ?? []),
    loading: title.loading || asked.loading,
    reload: () => Promise.all([title.reload(), asked.reload()]),
  };
}
