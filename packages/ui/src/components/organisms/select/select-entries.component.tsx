import { type ReactElement, useMemo } from 'react';
import { SelectRowContext, type SelectRowState } from './select-context';
import { GroupFrame } from './select-group.component';
import type { SelectEntry } from './select-tree';

interface SelectEntriesProps {
  entries: readonly SelectEntry[];
  rowAt: (row: number, group: string | undefined) => SelectRowState;
  onGroupLayout?: (group: string, y: number) => void;
  group?: string;
}

interface RowSlotProps {
  element: ReactElement;
  row: number;
  group: string | undefined;
  rowAt: SelectEntriesProps['rowAt'];
}

function RowSlot({ element, row, group, rowAt }: Readonly<RowSlotProps>) {
  const state = useMemo(() => rowAt(row, group), [rowAt, row, group]);
  return <SelectRowContext value={state}>{element}</SelectRowContext>;
}

/** The options as they were written: each row in the state its surface gives
 *  it, each group in its frame. */
function SelectEntries({ entries, rowAt, onGroupLayout, group }: Readonly<SelectEntriesProps>) {
  return entries.map((entry) => {
    if (entry.kind === 'row') {
      return (
        <RowSlot
          key={entry.element.key}
          element={entry.element}
          row={entry.row}
          group={group}
          rowAt={rowAt}
        />
      );
    }
    if (entry.kind === 'group') {
      return (
        <GroupFrame
          key={entry.key}
          group={entry.key}
          labelled={entry.labelled}
          onLayout={onGroupLayout}
        >
          <SelectEntries entries={entry.entries} rowAt={rowAt} group={entry.key} />
        </GroupFrame>
      );
    }
    return entry.element;
  });
}

export { SelectEntries };
