import type { CalendarEntry } from '@kromatv/client/requests';
import { useQueryClient } from '@tanstack/react-query';
import { epKey, type MissingGroup } from '#web/features/requests/missing/missing-model';
import {
  actionOf,
  carryOut,
  type GroupAction,
  type MissingRights,
  sharedAction,
} from '#web/features/requests/missing/missing-verbs';
import { useKeySet } from '#web/features/requests/missing/use-key-set.hook';
import { usePermission } from '#web/features/requests/use-permission.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { useLater } from '#web/shared/lib/use-later.hook';
import { useRefused } from '#web/shared/lib/use-refused.hook';

export interface MissingActions {
  selected: ReadonlySet<string>;
  busyKeys: ReadonlySet<string>;
  startedKeys: ReadonlySet<string>;
  selectedCount: number;
  canMonitor: boolean;
  selectedAction: GroupAction | 'mixed';
  actionOf: (group: MissingGroup) => GroupAction;
  toggleRow: (key: string) => void;
  toggleGroup: (group: MissingGroup, pick: boolean) => void;
  clearSelection: () => void;
  run: (group: MissingGroup, items: readonly CalendarEntry[]) => void;
  runSelected: () => void;
}

const STARTED_MARK_MS = 30_000;

function useRun(rights: MissingRights, onStarted: (keys: readonly string[]) => void) {
  const { queries } = useWebRuntime();
  const { client } = useAuth();
  const cache = useQueryClient();
  const busy = useKeySet();
  const started = useKeySet();
  const later = useLater();
  const refused = useRefused();

  const start = async (group: MissingGroup, items: readonly CalendarEntry[]) => {
    const keys = items.map(epKey);
    busy.add(keys);
    const done = await carryOut({ client, rights, group, items }).catch(refused);
    if (done) {
      started.add(keys);
      onStarted(keys);
      later(() => started.drop(keys), STARTED_MARK_MS);
    }
    busy.drop(keys);
    void cache.invalidateQueries({ queryKey: queries.userQueries.missing().queryKey });
  };

  return {
    busyKeys: busy.keys,
    startedKeys: started.keys,
    run: (group: MissingGroup, items: readonly CalendarEntry[]) => void start(group, items),
  };
}

function pickedIn(groups: readonly MissingGroup[], selected: ReadonlySet<string>) {
  return groups
    .map((group) => ({ group, items: group.items.filter((item) => selected.has(epKey(item))) }))
    .filter(({ items }) => items.length > 0);
}

/** What the reader can do about the missing titles in `groups`, which rows they
 * picked, and where each action stands. A row stays marked started for thirty
 * seconds. */
export function useMissingActions(groups: readonly MissingGroup[]): MissingActions {
  const rights = {
    canMonitor: usePermission('library.manage'),
    canManage: usePermission('requests.manage'),
  };
  const selection = useKeySet();
  const { busyKeys, startedKeys, run } = useRun(rights, selection.drop);
  const picked = pickedIn(groups, selection.keys);

  return {
    selected: selection.keys,
    busyKeys,
    startedKeys,
    selectedCount: picked.reduce((count, { items }) => count + items.length, 0),
    canMonitor: rights.canMonitor,
    selectedAction: sharedAction(picked.map(({ group }) => actionOf(group, rights))),
    actionOf: (group) => actionOf(group, rights),
    toggleRow: (key) => (selection.keys.has(key) ? selection.drop([key]) : selection.add([key])),
    toggleGroup: (group, pick) => (pick ? selection.add : selection.drop)(group.items.map(epKey)),
    clearSelection: selection.clear,
    run,
    runSelected: () => {
      for (const { group, items } of picked) {
        run(group, items);
      }
    },
  };
}
