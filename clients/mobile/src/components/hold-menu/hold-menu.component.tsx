import { useState } from 'react';
import { ActionSheet } from '#mobile/components/more-actions.component';
import { buzz } from './buzz';
import type { HoldMenuProps } from './hold-menu-props';
import { useShownSheet } from './shown-sheet.hook';

type HeldSheetProps = Pick<HoldMenuProps, 'name' | 'entries'> & { onClose: () => void };

function HeldSheet({ name, entries, onClose }: Readonly<HeldSheetProps>) {
  const sheet = useShownSheet();
  return <ActionSheet ref={sheet} title={name} entries={entries} onDismiss={onClose} />;
}

/** A row whose long press buzzes and opens a sheet of its entries, where the
 *  system has no context menu of its own. */
export function HoldMenu({ name, entries, children }: Readonly<HoldMenuProps>) {
  const [held, setHeld] = useState(false);
  const onLongPress = () => {
    buzz();
    setHeld(true);
  };
  return (
    <>
      {children({ onLongPress, a11yActions: entries })}
      {held ? <HeldSheet name={name} entries={entries} onClose={() => setHeld(false)} /> : null}
    </>
  );
}
