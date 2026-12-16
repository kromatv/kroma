// <Select>'s two presentations of its options, and the one thing that picks
// between them: the dialog a D-pad drives, and the anchored listbox popover a
// pointer drives.

import { useId, useState } from 'react';
import { useListKeys, useRowInView } from '#ui/lib/popup/anchored-keys.hook';
import {
  focusTrigger,
  useActiveDescendant,
  useAnchoredPlacement,
  useTriggerFocus,
  useTriggerKeys,
} from '#ui/lib/popup/anchored-panel';
import { AnchoredPopup, LISTBOX } from '#ui/lib/popup/anchored-popup.component';
import { useFocusVisible } from '#ui/lib/focus/focus-visible.hook';
import { PresentedSurface } from '#ui/lib/surface/presented-surface.component';
import type { SelectOption, SelectRowState } from './select-context';
import { SelectEntries } from './select-entries.component';
import { SelectOptionsDialog } from './select-options-dialog.component';
import { useGroupedRowLayout } from './select-row-layout.hook';
import type { SelectSurfaceProps } from './select-surface';

function SelectOptions(props: Readonly<SelectSurfaceProps>) {
  return <PresentedSurface props={props} dialog={SelectOptionsDialog} panel={SelectPopover} />;
}

const MIN_WIDTH = 160;
const MAX_HEIGHT = 320;

function firstEnabled(options: readonly SelectOption[], values: readonly string[]): number {
  const chosen = options.findIndex((option) => values.includes(option.value) && !option.disabled);
  if (chosen >= 0) {
    return chosen;
  }
  return Math.max(
    0,
    options.findIndex((option) => !option.disabled),
  );
}

function SelectPopover({
  onDismiss,
  label,
  options,
  entries,
  values,
  multiple,
  onPick,
  anchor,
}: Readonly<SelectSurfaceProps>) {
  const baseId = useId();
  const [active, setActive] = useState(() => firstEnabled(options, values));
  const keyed = useFocusVisible(active);
  const { scroll, onRowLayout } = useRowInView(active);
  const laid = useGroupedRowLayout(onRowLayout);

  const at = useAnchoredPlacement(anchor, {
    minWidth: MIN_WIDTH,
    matchWidth: true,
    maxHeight: MAX_HEIGHT,
    grow: true,
  });
  useTriggerFocus(anchor);
  const { onKeyDown } = useListKeys({
    count: options.length,
    active,
    setActive,
    disabledAt: (i) => options[i]?.disabled === true,
    labelAt: (i) => options[i]?.label ?? '',
    onPick: (i) => {
      const option = options[i];
      if (option) {
        onPick(option.value);
      }
    },
    onClose: () => onDismiss('escape'),
  });

  useTriggerKeys(anchor, { listId: `${baseId}-list`, haspopup: LISTBOX, onKeyDown });
  useActiveDescendant(anchor, `${baseId}-${active}`);

  const row = (index: number, group: string | undefined): SelectRowState => ({
    presentation: 'panel',
    nativeID: `${baseId}-${index}`,
    active: index === active,
    keyed,
    onHoverIn: () => setActive(index),
    onPicked: () => focusTrigger(anchor),
    onLayout: (y, height) => laid.onRow(index, { group, y, height }),
  });

  if (!at) {
    return null;
  }

  return (
    <AnchoredPopup
      at={at}
      role={LISTBOX}
      label={label}
      multiselectable={multiple}
      listId={`${baseId}-list`}
      onDismiss={() => onDismiss('outside')}
      scroll={scroll}
    >
      <SelectEntries entries={entries} rowAt={row} onGroupLayout={laid.onGroup} />
    </AnchoredPopup>
  );
}

export { SelectOptions };
