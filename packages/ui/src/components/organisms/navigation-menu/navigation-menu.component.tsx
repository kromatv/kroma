import type { Direction } from '@kromatv/spatial-nav';
import { type ReactNode, useId, useMemo, useRef } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { Box, Row } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { useControl } from '#ui/lib/control';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { nameOf } from '#ui/lib/a11y/name-of';
import {
  ItemContext,
  type NavigationMenuItemState,
  type NavigationMenuState,
  type NavigationMenuValueDetails,
  navigationMenuControl,
  RootContext,
  useNavigationMenu,
  useNavigationMenuItem,
} from './navigation-menu-context';
import { Hint, Label, Link } from './navigation-menu-link.component';
import { Popup } from './navigation-menu-popup.component';
import { navigationMenuVariants } from './navigation-menu-variants';

interface NavigationMenuRootProps {
  /** Present: you own it. The `value` of the item whose panel is open, empty
   *  while none is. */
  value?: string;
  defaultValue?: string;
  /** `details.reason` says what opened or closed a panel; `details.cancel()`
   *  keeps it as it was. */
  onValueChange?: (next: string, details: NavigationMenuValueDetails) => void;
  /** Names the navigation landmark: what the links are links to. */
  label?: string;
  /** The control shell's size, defaulting to the app's. */
  size?: ControlSize;
  /** The <NavigationMenu.Item>s along the bar. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Root({ label, size, children, style, ...props }: Readonly<NavigationMenuRootProps>) {
  const [{ value, setValue, toggle, open }] = useControl(navigationMenuControl, props);
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const state = useMemo<NavigationMenuState>(
    () => ({ value, setValue, toggle, open, size: shell }),
    [value, setValue, toggle, open, shell],
  );
  return (
    <RootContext value={state}>
      <FocusRegion>
        <Box role="navigation" accessibilityLabel={label} style={style}>
          <Row role="list" wrap align="center" gap={Math.round(CONTROL[shell].gap / 4)}>
            {children}
          </Row>
        </Box>
      </FocusRegion>
    </RootContext>
  );
}

interface NavigationMenuItemProps {
  /** Names the item in the Root's `value`; defaults to one of its own. */
  value?: string;
  /** A <NavigationMenu.Trigger> and the <NavigationMenu.Popup> it opens, or a
   *  <NavigationMenu.Link> on its own. */
  children: ReactNode;
}

/** One entry of the bar. */
function Item({ value, children }: Readonly<NavigationMenuItemProps>) {
  const menu = useNavigationMenu('Item');
  const id = useId();
  const own = value ?? id;
  const anchor = useRef<View>(null);
  const open = menu.value === own;
  const item = useMemo<NavigationMenuItemState>(() => ({ value: own, open, anchor }), [own, open]);
  return (
    <ItemContext value={item}>
      <Box row align="center" role="listitem">
        {children}
      </Box>
    </ItemContext>
  );
}

interface NavigationMenuTriggerProps {
  /** The trigger's name; a chevron after it says it opens a panel. */
  children: ReactNode;
  /** Names the trigger and draws nothing; defaults to its plain text. */
  label?: string;
  disabled?: boolean;
}

function useTriggerMoves({ value, open }: Pick<NavigationMenuItemState, 'value' | 'open'>) {
  const menu = useNavigationMenu('Trigger');
  const onKey = (direction: Direction) => {
    if (direction !== 'down' || open) {
      return false;
    }
    menu.open(value);
    return true;
  };
  const onHoverIn = () => {
    if (menu.value !== '' && !open) {
      menu.setValue(value, 'hover');
    }
  };
  return { size: menu.size, toggle: () => menu.toggle(value), onKey, onHoverIn };
}

/** What opens its item's panel: a press, or Down under a D-pad, which also
 *  moves the focus into it. One focus stop on the bar. */
function Trigger({ children, label, disabled }: Readonly<NavigationMenuTriggerProps>) {
  const { value, open, anchor } = useNavigationMenuItem('Trigger');
  const { size, toggle, onKey, onHoverIn } = useTriggerMoves({ value, open });
  return (
    <Focusable
      ref={anchor}
      label={label ?? nameOf(children)}
      disabled={disabled}
      expanded={open}
      onPress={toggle}
      onKey={onKey}
      onHoverIn={onHoverIn}
      sv={navigationMenuVariants}
      vars={{ size, open }}
    >
      {(state) => (
        <>
          {typeof children === 'string' ? (
            <Text style={state.slots.label}>{children}</Text>
          ) : (
            children
          )}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} {...state.slots.icon} />
        </>
      )}
    </Focusable>
  );
}

/**
 * A bar of links to the sections of a site, where a trigger opens a panel of
 * the links under it.
 *
 * ```tsx
 * <NavigationMenu.Root label="Docs">
 *   <NavigationMenu.Item>
 *     <NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
 *     <NavigationMenu.Popup>
 *       <NavigationMenu.Link onPress={openIntroduction}>Introduction</NavigationMenu.Link>
 *     </NavigationMenu.Popup>
 *   </NavigationMenu.Item>
 * </NavigationMenu.Root>
 * ```
 */
const NavigationMenu = { Root, Item, Trigger, Popup, Link, Label, Hint };

export type { NavigationMenuReason, NavigationMenuValueDetails } from './navigation-menu-context';
export type { NavigationMenuLinkProps } from './navigation-menu-link.component';
export type { NavigationMenuPopupProps } from './navigation-menu-popup.component';
export type { NavigationMenuItemProps, NavigationMenuRootProps, NavigationMenuTriggerProps };
export { NavigationMenu, navigationMenuVariants };
