import { type ReactElement, type ReactNode, type RefObject, useMemo } from 'react';
import type { View } from 'react-native';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { useGroupSlot } from '#ui/lib/parts/group-shape';
import { directChildren } from '#ui/lib/parts/parts';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { MenuChoiceKeepers } from './menu-choice';
import { MenuContext, type MenuOpenDetails, MenuTreeContext, useMenu } from './menu-context';
import { Group, GroupLabel, Header, Panel, Separator } from './menu-group.component';
import { Item, Trailing } from './menu-item';
import { List } from './menu-list.component';
import { Region } from './menu-region.component';
import { Indicator } from './menu-row-parts';
import { Submenu } from './menu-submenu.component';
import { MenuSurface } from './menu-surface.component';
import { isEntry, menuOf } from './menu-tree';
import { useMenuRoot } from './use-menu-root.hook';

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
   *  DIRECT children take part, and a group's or a submenu's own. One
   *  <Menu.Panel> in their place asks for them once the menu is opened. */
  children: ReactNode;
}

function Root({
  label,
  align = 'end',
  presentation = 'auto',
  children,
  ...props
}: Readonly<MenuRootProps>) {
  const { state, origin } = useMenuRoot({ label, ...props });
  const tree = useMemo(
    () => ({ ...menuOf(children, label), presentation }),
    [children, label, presentation],
  );
  return (
    <MenuContext value={state}>
      <MenuTreeContext value={tree}>
        {directChildren(children).filter((node) => !isEntry(node))}
        <MenuChoiceKeepers groups={tree.choices}>
          <MenuSurface
            open={state.open && origin.by !== 'system'}
            held={origin.by === 'region'}
            presentation={presentation}
            align={align}
            anchor={state.anchor}
            point={origin.point}
            onDismiss={(reason) => state.setOpen(false, reason)}
          />
        </MenuChoiceKeepers>
      </MenuTreeContext>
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
  // In a <ButtonGroup> the button takes the group's height.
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

// Its own component: used as a ref inside Trigger, `anchor` makes the React Compiler refuse the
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
  Panel,
  List,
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
export type { MenuDismissReason, MenuOpenReason } from './menu-context';
export type { MenuItemProps, MenuTone } from './menu-item';
export type { MenuHold, MenuRegionProps, MenuSide } from './menu-region.component';
export type { MenuSubmenuProps } from './menu-submenu.component';
export type { MenuOpenDetails, MenuPresentation, MenuRootProps, MenuTriggerBind, MenuTriggerProps };
export { Menu };
