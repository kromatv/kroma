// <Menu>: the anchored action menu behind a "..." trigger (a download row's
// pause/retry/remove, a card's overflow). The trigger is the kit's round icon
// button; where the items appear is the shell's decision (see ./menu-surface).

import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { View } from 'react-native';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { useControl } from '#ui/lib/control';
import { useGroupSlot } from '#ui/lib/parts/group-shape';
import { directChildren } from '#ui/lib/parts/parts';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { MenuChoiceKeepers } from './menu-choice';
import {
  MenuContext,
  type MenuDismissReason,
  type MenuOpenDetails,
  type MenuPoint,
  type MenuState,
  menuControl,
  useMenu,
} from './menu-context';
import { Group, GroupLabel, Header, Separator } from './menu-group.component';
import { Item, Trailing } from './menu-item';
import { Region } from './menu-region.component';
import { Indicator } from './menu-row.component';
import { Submenu } from './menu-submenu.component';
import { MenuSurface } from './menu-surface.component';
import { isEntry, menuOf } from './menu-tree';

type MenuPresentation = SurfacePresentation;

interface MenuRootProps {
  /** Names the menu and, unless it names itself, the trigger. */
  label?: string;
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it; `details.cancel()` keeps
   *  it as it was. */
  onOpenChange?: (open: boolean, details: MenuOpenDetails) => void;
  /** Which trigger edge the panel hugs. `end` for a right-pinned row action. */
  align?: 'start' | 'end';
  /** Where the items appear: `auto` (the default) asks the shell, and then the
   *  platform - a dialog under a D-pad, an anchored panel under a pointer.
   *  Naming one overrides both. */
  presentation?: MenuPresentation;
  /** A <Menu.Trigger> or a <Menu.Region>, then the menu: <Menu.Header>,
   *  <Menu.Item>s, <Menu.Group>s, <Menu.Submenu>s and <Menu.Separator>s. Only
   *  DIRECT children take part, and a group's or a submenu's own. */
  children: ReactNode;
}

function Root({
  label,
  align = 'end',
  presentation = 'auto',
  children,
  ...props
}: Readonly<MenuRootProps>) {
  const [{ open, setOpen, trigger }] = useControl(menuControl, props);
  const anchor = useRef<View>(null);
  const [point, setPoint] = useState<MenuPoint | null>(null);
  const { level, choices } = menuOf(children, label);

  const dismiss = (reason: MenuDismissReason) => setOpen(false, reason);
  const openAt = useCallback(
    (at: MenuPoint | null) => {
      setPoint(at);
      trigger();
    },
    [trigger],
  );

  const state = useMemo<MenuState>(
    () => ({ open, label, anchor, setOpen, trigger, openAt }),
    [open, label, setOpen, trigger, openAt],
  );

  return (
    <MenuContext value={state}>
      {directChildren(children).filter((node) => !isEntry(node))}
      <MenuChoiceKeepers groups={choices}>
        <MenuSurface
          open={open}
          presentation={presentation}
          level={level}
          align={align}
          anchor={anchor}
          point={point}
          onDismiss={dismiss}
        />
      </MenuChoiceKeepers>
    </MenuContext>
  );
}

interface MenuTriggerBind {
  ref: RefObject<View | null>;
  expanded: boolean;
  onPress: () => void;
}

interface MenuTriggerProps extends Omit<IconButtonProps, 'onPress' | 'expanded' | 'ref'> {
  /** A control of your own in place of the round icon button. Spread `bind`
   *  onto the PRESSABLE element: it anchors the surface and opens it. */
  render?: (bind: MenuTriggerBind, state: { open: boolean }) => ReactElement;
}

/** What opens the menu. `children` are the button's FACE, not a control of
 *  their own - a pressable in there is a second stop for the D-pad; use
 *  `render` for a trigger the caller owns. */
function Trigger({
  render,
  icon = 'dots-vertical',
  diameter,
  variant = 'ghost',
  label,
  ...button
}: Readonly<MenuTriggerProps>) {
  const { open, label: menuLabel, anchor, trigger } = useMenu('Trigger');
  // Standalone, the kebab is a quiet 32px dot. Welded into a <ButtonGroup> it
  // must stand the group's own control height, or a 32px square hangs off a
  // 40px neighbour; leaving diameter unset lets <IconButton> take the group's.
  const grouped = useGroupSlot() !== null;
  const size = diameter ?? (grouped ? undefined : 32);
  const bind: MenuTriggerBind = {
    ref: anchor,
    expanded: open,
    onPress: trigger,
  };
  if (render) {
    return render(bind, { open });
  }
  return (
    <TriggerButton
      {...button}
      anchor={anchor}
      icon={icon}
      label={label ?? menuLabel}
      diameter={size}
      variant={variant}
      expanded={open}
      onPress={bind.onPress}
    />
  );
}

// Its own component so `anchor` is only spent as a JSX ref here: used that way
// inside Trigger, the React Compiler types it as a ref and refuses the
// `render(bind)` call above.
function TriggerButton({
  anchor,
  ...button
}: Readonly<IconButtonProps & { anchor: RefObject<View | null> }>) {
  return <IconButton {...button} ref={anchor} />;
}

const Menu = {
  Root,
  Trigger,
  Region,
  Header,
  Group,
  GroupLabel,
  Item,
  Trailing,
  Indicator,
  Submenu,
  Separator,
};

export type {
  MenuCheckboxDetails,
  MenuCheckboxGroupProps,
  MenuGroupProps,
  MenuRadioDetails,
  MenuRadioGroupProps,
} from './menu-choice';
export type { MenuOpenReason } from './menu-context';
export type { MenuItemProps, MenuTone } from './menu-item';
export type { MenuRegionProps, MenuSide } from './menu-region.component';
export type { MenuSubmenuProps } from './menu-submenu.component';
export type {
  MenuDismissReason,
  MenuOpenDetails,
  MenuPresentation,
  MenuRootProps,
  MenuTriggerBind,
  MenuTriggerProps,
};
export { Menu };
