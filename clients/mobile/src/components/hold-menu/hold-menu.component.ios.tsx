import { useTheme } from '@kromatv/ui/kit';
import { useState } from 'react';
import { HeldMenu, HeldMenuItems } from '../../../modules/held-menu';
import type { HoldMenuProps } from './hold-menu-props';

const LIFT_STARTS_MS = 150;

type EntriesProps = Pick<HoldMenuProps, 'entries'>;

function Entries({ entries }: Readonly<EntriesProps>) {
  const actions = entries.map(({ key, label, symbol }) => ({ id: key, label, symbol }));
  return (
    <HeldMenuItems
      groups={[{ row: false, actions }]}
      onPick={({ nativeEvent }) => entries.find(({ key }) => key === nativeEvent.id)?.onSelect()}
    />
  );
}

/** A row the system lifts into its context menu when held, with its haptic, its
 *  entries under it. */
export function HoldMenu({ entries, corner, children }: Readonly<HoldMenuProps>) {
  const theme = useTheme();
  const [held, setHeld] = useState(false);
  const hold = () => setHeld(true);
  return (
    <HeldMenu fill={theme.colors.surface1} corner={corner} onHold={hold}>
      {children({ onLongPress: hold, delayLongPress: LIFT_STARTS_MS, a11yActions: entries })}
      {held ? <Entries entries={entries} /> : null}
    </HeldMenu>
  );
}
