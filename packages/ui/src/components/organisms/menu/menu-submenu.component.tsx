import type { ReactNode } from 'react';
import { delegateOf } from '#ui/components/atoms/focusable';
import type { IconName } from '#ui/components/atoms/icon';
import { useMenuRow } from './menu-context';
import { MenuRow } from './menu-row.component';

interface MenuSubmenuProps {
  /** The row's words, and the title of its level in a D-pad's dialog. */
  label: string;
  icon?: IconName;
  disabled?: boolean;
  /** The submenu's entries, written as a <Menu.Root>'s are. */
  children: ReactNode;
}

const NO_DELEGATE = delegateOf(false, null);

/** A row that opens a menu of its own: beside it, at the row's end, under a
 *  pointer, and in place of the list, with a way back, under a D-pad. */
function Submenu({ label, icon, disabled = false }: Readonly<MenuSubmenuProps>) {
  const row = useMenuRow('Submenu');
  const face = {
    label,
    icon,
    disabled,
    danger: false,
    composed: undefined,
    trailing: null,
    submenu: true,
  };
  return <MenuRow row={row} face={face} delegate={NO_DELEGATE} />;
}

export type { MenuSubmenuProps };
export { Submenu };
