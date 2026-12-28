import type { ComponentType, ReactNode } from 'react';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { MenuCards } from './menu-cards.component';
import type { MenuSurfaceProps } from './menu-entries.component';
import { useLeave } from './menu-leave.hook';
import { useMenuLevels } from './menu-levels.hook';
import { isHeader, type MenuLevel } from './menu-tree';

function headOf({ entries }: MenuLevel): ReactNode {
  return entries
    .map((entry) =>
      entry.kind === 'face' && isHeader(entry.element) ? entry.element.props.children : null,
    )
    .find(Boolean);
}

interface MenuSurfaceSheetProps extends MenuSurfaceProps {
  sheet: ComponentType<SlidingSheetProps>;
}

/** The menu in the sheet of a phone, one level at a time on cards. */
export function MenuSurfaceSheet({ sheet: Sheet, ...surface }: Readonly<MenuSurfaceSheetProps>) {
  const { open, onDismiss } = surface;
  const { gone, ...leaving } = useLeave(onDismiss);
  const { level, deep, pop, rowAt } = useMenuLevels(surface, {
    presentation: 'sheet',
    ...leaving,
  });
  const { label = '', entries } = level;
  return (
    <Sheet
      open={open}
      title={label}
      header={headOf(level)}
      onBack={deep ? pop : undefined}
      onClose={() => onDismiss('outside')}
      onGone={gone}
    >
      <MenuCards entries={entries} rowAt={rowAt} />
    </Sheet>
  );
}
