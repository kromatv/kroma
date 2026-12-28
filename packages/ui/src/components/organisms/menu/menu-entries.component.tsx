import { type ReactElement, type RefObject, useMemo } from 'react';
import type { View } from 'react-native';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import type { MenuChoices } from './menu-choice';
import {
  type MenuDismissReason,
  type MenuPoint,
  MenuRowContext,
  type MenuRowState,
} from './menu-context';
import { GroupFrame } from './menu-group.component';
import type { MenuEntry, MenuLevel, MenuRowSpec } from './menu-tree';

/** What both presentations of a menu are handed by its Root. */
interface MenuSurfaceProps {
  open: boolean;
  /** Opened from the region it belongs to rather than from a trigger. */
  held: boolean;
  presentation: SurfacePresentation;
  level: MenuLevel;
  align: 'start' | 'end';
  onDismiss: (reason: MenuDismissReason) => boolean;
  anchor: RefObject<View | null>;
  point: MenuPoint | null;
}

/** The face a row's choice wears now, or none for a row that holds none. */
function choiceState(row: MenuRowSpec | undefined, choices: MenuChoices): MenuRowState['choice'] {
  const choice = row?.choice;
  const group = choice ? choices.get(choice.group) : undefined;
  if (!choice || !group) {
    return undefined;
  }
  return { checked: group.chosen(choice.value), multiple: group.multiple };
}

interface RowSlotProps {
  element: ReactElement;
  row: number;
  rowAt: (row: number) => MenuRowState;
}

function RowSlot({ element, row, rowAt }: Readonly<RowSlotProps>) {
  const state = useMemo(() => rowAt(row), [rowAt, row]);
  return <MenuRowContext value={state}>{element}</MenuRowContext>;
}

/** A level's entries as they were written: each row in the state its surface
 *  gives it, each group in its frame. */
function MenuEntries({
  entries,
  rowAt,
}: Readonly<{ entries: readonly MenuEntry[]; rowAt: (row: number) => MenuRowState }>) {
  return entries.map((entry) => {
    if (entry.kind === 'row') {
      return (
        <RowSlot key={entry.element.key} element={entry.element} row={entry.row} rowAt={rowAt} />
      );
    }
    if (entry.kind === 'group') {
      return (
        <GroupFrame key={entry.key} labelled={entry.labelled}>
          <MenuEntries entries={entry.entries} rowAt={rowAt} />
        </GroupFrame>
      );
    }
    return entry.element;
  });
}

export type { MenuSurfaceProps };
export { choiceState, MenuEntries, RowSlot };
