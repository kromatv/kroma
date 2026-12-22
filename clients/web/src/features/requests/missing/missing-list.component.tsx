import { useQuery } from '@tanstack/react-query';
import {
  groupByTitle,
  type MissingGroup,
  splitByFollowing,
  unitCount,
} from '#web/features/requests/missing/missing-model';
import { MissingSection } from '#web/features/requests/missing/missing-section.component';
import { MissingSkeleton } from '#web/features/requests/missing/missing-skeleton.component';
import { SearchAllButton } from '#web/features/requests/missing/search-all-button.component';
import { SelectionActions } from '#web/features/requests/missing/selection-actions.component';
import {
  type MissingActions,
  useMissingActions,
} from '#web/features/requests/missing/use-missing-actions.hook';
import { useSearchAll } from '#web/features/requests/missing/use-search-all.hook';
import { NoRequests } from '#web/features/requests/no-requests.component';
import { usePermission } from '#web/features/requests/use-permission.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const POLL_MS = 30_000;
const DISCOVER = { variant: 'glass', icon: 'search' } as const;

interface MissingSectionsProps {
  groups: readonly MissingGroup[];
  actions: MissingActions;
}

function MissingSections({ groups, actions }: Readonly<MissingSectionsProps>) {
  const canManage = usePermission('requests.manage');
  const { state, start } = useSearchAll();
  const { followed, unfollowed } = splitByFollowing(groups);
  return (
    <>
      <MissingSection title="requests.missingFollowed" mt={24} groups={followed} actions={actions}>
        {canManage ? (
          <SearchAllButton state={state} count={unitCount(followed)} onPress={() => void start()} />
        ) : null}
      </MissingSection>
      <MissingSection
        title="requests.missingUnfollowed"
        mt={32}
        groups={unfollowed}
        actions={actions}
      />
    </>
  );
}

/** What is aired and not on disk, as the Missing tab of the requests page. */
export function MissingList() {
  const { queries } = useWebRuntime();
  const { data: entries, isPending } = useQuery({
    ...queries.userQueries.missing(),
    refetchInterval: POLL_MS,
  });
  const groups = groupByTitle(entries ?? []);
  const actions = useMissingActions(groups);
  return (
    <>
      <SelectionActions actions={actions} />
      {isPending ? <MissingSkeleton /> : null}
      {entries?.length === 0 ? (
        <NoRequests icon="circle-check" title="requests.missingEmpty" button={DISCOVER} />
      ) : null}
      <MissingSections groups={groups} actions={actions} />
    </>
  );
}
