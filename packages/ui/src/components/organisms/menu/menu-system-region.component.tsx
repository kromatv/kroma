import { type ReactElement, useState } from 'react';
import type { HeldLift, HeldMenuBackend } from '#ui/lib/surface/held-menu';
import { MenuChoiceKeepers, useMenuChoices } from './menu-choice';
import { useMenu, useMenuTree } from './menu-context';
import { heldGroups, rowNamed } from './menu-held';
import { MenuWritten } from './menu-list.component';
import { type MenuLevel, pickRow } from './menu-tree';

interface SystemLinesProps {
  system: HeldMenuBackend;
  level: MenuLevel;
}

function SystemLines({ system: { Lines }, level }: Readonly<SystemLinesProps>) {
  const { setOpen } = useMenu('Region');
  const choices = useMenuChoices();
  const pick = (id: string) => {
    const row = rowNamed(level, id);
    if (row) {
      pickRow(row, { choices, dismiss: (reason) => setOpen(false, reason) });
    }
  };
  return <Lines groups={heldGroups(level, choices)} onPick={pick} />;
}

interface SystemRegionProps {
  system: HeldMenuBackend;
  lift: HeldLift;
  /** The region's control, given what the first moment of a hold runs. */
  children: (onHold: () => void) => ReactElement;
}

/** A region the system lifts into its own menu. The lines are worked out from
 *  the first hold on, so a row at rest costs one view. */
export function SystemRegion({ system, lift, children }: Readonly<SystemRegionProps>) {
  const { showSystem } = useMenu('Region');
  const { choices } = useMenuTree('Region');
  const [held, setHeld] = useState(false);
  const hold = () => setHeld(true);
  return (
    <system.Area lift={lift} onHold={hold} onOpenChange={showSystem}>
      {children(hold)}
      {held ? (
        <MenuChoiceKeepers groups={choices}>
          <MenuWritten>{(level) => <SystemLines system={system} level={level} />}</MenuWritten>
        </MenuChoiceKeepers>
      ) : null}
    </system.Area>
  );
}
