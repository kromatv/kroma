import { sharedStyle, sv, useStyleScope } from '#ui/core';
import { nestedRadius } from '#ui/core/tokens';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { Menu, type MenuRootProps } from '#ui/components/organisms/menu';
import { focusTrigger } from '#ui/lib/popup/anchored-panel';
import { useDirection } from '#ui/lib/language/direction';
import { CONTROL, controlRadius } from '#ui/lib/field/field-shell';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { partContext } from '#ui/lib/parts/part-context';
import { partsOf } from '#ui/lib/parts/parts';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { barStep } from './menubar-keys';

const menubarTriggerVariants = sv({
  slots: {
    root: { row: true, align: 'center', px: 10, py: 5, ':hover': { bg: 'tint/7' } },
    ink: { color: 'text/80', fontWeight: '600' },
  },
  variants: {
    open: { true: { root: { bg: 'tint/10' }, ink: { color: 'text' } } },
  },
  defaults: { open: false },
});

interface MenubarState {
  open: number | null;
  count: number;
  focused: number;
  setFocused: (index: number) => void;
  report: (index: number, open: boolean) => void;
  register: (index: number, anchor: RefObject<View | null>) => () => void;
  step: (to: number) => void;
}

const [BarContext, useBar] = partContext<MenubarState>('Menubar.Root');

const SlotContext = createContext(0);

interface MenubarRootProps {
  /** Names the bar to assistive tech. */
  label?: string;
  /** The <Menubar.Menu>s, in the order they sit. Only DIRECT children take part. */
  children: ReactNode;
}

function afterReport(now: number | null, { index, opened }: { index: number; opened: boolean }) {
  if (opened) {
    return index;
  }
  return now === index ? null : now;
}

function useBarState(count: number): MenubarState {
  const [open, setOpen] = useState<number | null>(null);
  const [focused, setFocused] = useState(0);
  const [anchors] = useState(() => new Map<number, RefObject<View | null>>());
  const report = useStableCallback((index: number, opened: boolean) =>
    setOpen((now) => afterReport(now, { index, opened })),
  );
  const register = useStableCallback((index: number, anchor: RefObject<View | null>) => {
    anchors.set(index, anchor);
    return () => anchors.delete(index);
  });
  const step = useStableCallback((to: number) => {
    const anchor = anchors.get(to);
    if (open !== null) {
      setOpen(to);
    } else if (anchor) {
      focusTrigger(anchor);
    }
  });
  return useMemo(
    () => ({ open, count, focused, setFocused, report, register, step }),
    [open, count, focused, report, register, step],
  );
}

function Root({ label, children }: Readonly<MenubarRootProps>) {
  const menus = partsOf(children, MenuPart);
  const state = useBarState(menus.length);
  return (
    <BarContext value={state}>
      <RingScope placement="inside">
        <FocusRegion>
          <Box
            row
            self="flex-start"
            align="center"
            gap={MEMBER_INSET}
            p={MEMBER_INSET}
            radius={CONTROL.sm.radius}
            border="border"
            bg="surface2"
            role="menubar"
            accessibilityLabel={label}
          >
            {menus.map((menu, index) => (
              <SlotContext key={menu.key} value={index}>
                {menu}
              </SlotContext>
            ))}
          </Box>
        </FocusRegion>
      </RingScope>
    </BarContext>
  );
}

type MenubarMenuProps = Omit<MenuRootProps, 'open' | 'defaultOpen'>;

function textOf(node: ReactNode): string | undefined {
  return typeof node === 'string' ? node : undefined;
}

/** One menu of the bar: a <Menubar.Trigger>, then the menu's items, written as
 *  a <Menu.Root>'s are. The bar holds it open or closed, and it is named by its
 *  trigger's words unless `label` names it. */
function MenuPart({
  label,
  align = 'start',
  onOpenChange,
  children,
  ...menu
}: Readonly<MenubarMenuProps>) {
  const bar = useBar('Menu');
  const index = useContext(SlotContext);
  const [trigger] = partsOf(children, Trigger);
  return (
    <Menu.Root
      {...menu}
      label={label ?? textOf(trigger?.props.children)}
      align={align}
      open={bar.open === index}
      onOpenChange={(next, details) => {
        onOpenChange?.(next, details);
        if (!details.canceled) {
          bar.report(index, next);
        }
      }}
    >
      {children}
    </Menu.Root>
  );
}

interface BarButtonProps {
  anchor: RefObject<View | null>;
  open: boolean;
  onPress: () => void;
  children: string;
}

function useBarKeys({ onPress }: Readonly<{ onPress: () => void }>) {
  const bar = useBar('Trigger');
  const index = useContext(SlotContext);
  const direction = useDirection();
  const scoped = useInsideFocusScope();
  if (scoped) {
    return undefined;
  }
  return (event: { nativeEvent: { key: string }; preventDefault: () => void }) => {
    const to = barStep(event.nativeEvent.key, { index, count: bar.count, direction });
    if (to === null) {
      return;
    }
    event.preventDefault();
    if (to === 'open') {
      onPress();
    } else {
      bar.step(to);
    }
  };
}

function useTriggerShape() {
  const scope = useStyleScope();
  const radius = nestedRadius(controlRadius(CONTROL.sm, scope), MEMBER_INSET);
  return sharedStyle(`menubar:trigger:${radius}`, { radius }, scope);
}

function BarButton({ anchor, open, onPress, children }: Readonly<BarButtonProps>) {
  const bar = useBar('Trigger');
  const index = useContext(SlotContext);
  const onKeyDown = useBarKeys({ onPress });
  const shape = useTriggerShape();
  const { register } = bar;
  useEffect(() => register(index, anchor), [register, index, anchor]);
  return (
    <Box onKeyDown={onKeyDown}>
      <Focusable
        ref={anchor}
        role="menuitem"
        label={children}
        expanded={open}
        tabbable={bar.focused === index}
        onFocus={() => bar.setFocused(index)}
        onPress={onPress}
        sv={menubarTriggerVariants}
        vars={{ open }}
        style={shape}
      >
        {(focus) => (
          <Text variant="meta" style={focus.slots.ink}>
            {children}
          </Text>
        )}
      </Focusable>
    </Box>
  );
}

/** What opens one menu of the bar: its name, written as the words it shows. */
function Trigger({ children }: Readonly<{ children: string }>) {
  return (
    <Menu.Trigger
      render={(bind, { open }) => (
        <BarButton anchor={bind.ref} open={open} onPress={bind.onPress}>
          {children}
        </BarButton>
      )}
    />
  );
}

const Menubar = { Root, Menu: MenuPart, Trigger };

export type { MenubarMenuProps, MenubarRootProps };
export { Menubar };
