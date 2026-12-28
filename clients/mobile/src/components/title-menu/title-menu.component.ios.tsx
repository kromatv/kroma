import { useGround, useTheme } from '@kromatv/ui/kit';
import { useState } from 'react';
import { radius } from '#mobile/lib/theme';
import { type HeldGroup, HeldMenu, HeldMenuItems } from '../../../modules/held-menu';
import { type MenuTitle, type QuickAction, useQuickActions } from './quick-actions.hook';
import type { PhoneTitleMenuProps } from './title-menu-props';

const LIFT_STARTS_MS = 150;

const linesOf = (actions: readonly QuickAction[]) =>
  actions.map(({ id, label, symbol }) => ({ id, label, symbol }));

function TitleItems({ title }: Readonly<{ title: MenuTitle }>) {
  const { lead, rating, marks, report } = useQuickActions(title);
  const groups: HeldGroup[] = [
    { row: false, actions: linesOf([lead]) },
    { row: true, actions: linesOf(rating) },
    { row: false, actions: linesOf(marks) },
    { row: false, actions: linesOf([report]) },
  ];
  const pick = (id: string) =>
    [lead, ...rating, ...marks, report].find((action) => action.id === id)?.run();
  return (
    <HeldMenuItems
      groups={groups.filter(({ actions }) => actions.length > 0)}
      onPick={({ nativeEvent }) => pick(nativeEvent.id)}
    />
  );
}

/** A tile the system lifts into its context menu when held, with its haptic,
 *  the title's quick actions under it. They are worked out once it is held, so
 *  a tile at rest costs one view. A finger still down once the lift has begun
 *  is a hold, so lifting it early opens nothing. */
export function TitleMenu({
  title,
  children,
  radius: corner = radius.sm,
}: Readonly<PhoneTitleMenuProps>) {
  const theme = useTheme();
  const [held, setHeld] = useState(false);
  const hold = () => setHeld(true);
  return (
    <HeldMenu fill={theme.colors.bg} corner={corner} dark={useGround() === 'dark'} onHold={hold}>
      {children({ onLongPress: hold, delayLongPress: LIFT_STARTS_MS })}
      {held ? <TitleItems title={title} /> : null}
    </HeldMenu>
  );
}
