import { epKey, type MissingGroup } from '#web/features/requests/missing/missing-model';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';

type RowMarks = Pick<MissingActions, 'busyKeys' | 'startedKeys' | 'selected'>;

/** Where the rows of `group` stand, taken together: started once every one of them is
 * and none is being asked for again. */
export function groupMarks(
  group: MissingGroup,
  { busyKeys, startedKeys, selected }: Readonly<RowMarks>,
) {
  const keys = group.items.map(epKey);
  const busy = keys.some((key) => busyKeys.has(key));
  const allPicked = keys.every((key) => selected.has(key));
  return {
    busy,
    started: !busy && keys.every((key) => startedKeys.has(key)),
    allPicked,
    somePicked: !allPicked && keys.some((key) => selected.has(key)),
  };
}
