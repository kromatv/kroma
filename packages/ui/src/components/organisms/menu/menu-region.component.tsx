import type { ReactNode, RefObject } from 'react';
import type { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { useKitSettings } from '#ui/lib/kit-settings';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { slotted } from '#ui/lib/parts/slot.component';
import type { AnchorSide } from '#ui/lib/popup/place-beside';
import type { HeldLift } from '#ui/lib/surface/held-menu';
import { type MenuPoint, useMenu, useMenuTree } from './menu-context';
import { spokenActions } from './menu-held';
import { SystemRegion } from './menu-system-region.component';

/** Which side of the point a context menu opens on. */
type MenuSide = AnchorSide;

/** What a region hands the control written in it under `asChild`: a component
 *  of your own takes these and passes them to the control it draws. */
type MenuHold = Pick<FocusableProps, 'ref' | 'onLongPress' | 'delayLongPress' | 'a11yActions'>;

interface MenuRegionProps {
  /** One stop for the keys, so nothing in it is pressable. Under `asChild` it is
   *  the one control that is that stop, which keeps its own press. */
  children: ReactNode;
  /** Make the control the children name the region, in place of one of the
   *  region's own. */
  asChild?: boolean;
  /** Which side of the point the menu opens on, flipped where there is no room. */
  side?: MenuSide;
  /** What a system that lifts the region draws under it: a `card` (the default),
   *  for a row, the ground of the `page`, for a picture with words under it, or
   *  nothing, `bare`, for a tile that is a shape of its own. */
  lift?: HeldLift;
  /** What a plain press does; holding the region opens the menu instead. Under
   *  `asChild` the control has its own. */
  onPress?: () => void;
}

function pointAt({ x, y }: { x: number; y: number }, side: MenuSide): MenuPoint {
  return { box: { left: x, top: y, width: 0, height: 0 }, side };
}

type HeldControlProps = Pick<MenuRegionProps, 'asChild' | 'children' | 'onPress'> &
  Pick<FocusableProps, 'onLongPress' | 'delayLongPress'>;

function HeldControl({ asChild, children, onPress, ...press }: Readonly<HeldControlProps>) {
  const { anchor } = useMenu('Region');
  const { level } = useMenuTree('Region');
  const hold = { ...press, a11yActions: spokenActions(level) };
  if (asChild) {
    return <AnchoredChild {...hold} anchor={anchor} control={children} />;
  }
  return (
    <Focusable {...hold} ref={anchor} onPress={onPress}>
      {children}
    </Focusable>
  );
}

function AnchoredChild({
  anchor,
  control,
  ...hold
}: Readonly<Omit<MenuHold, 'ref'> & { anchor: RefObject<View | null>; control: ReactNode }>) {
  return slotted(control, { ...hold, ref: anchor });
}

function useSystemMenu() {
  const { heldMenu } = useKitSettings();
  const { presentation } = useMenuTree('Region');
  const driven = useInsideFocusScope();
  return presentation === 'auto' && !driven ? heldMenu : null;
}

function KitRegion({ side = 'bottom', ...control }: Readonly<Omit<MenuRegionProps, 'lift'>>) {
  const { open, openAt } = useMenu('Region');
  const { buzz } = useKitSettings();
  const hold = () => {
    if (!open) {
      buzz?.();
      openAt(null);
    }
  };
  return (
    <Box
      onContextMenu={(event) => {
        event.preventDefault();
        const { clientX, clientY } = event.nativeEvent;
        openAt(pointAt({ x: clientX, y: clientY }, side));
      }}
    >
      <HeldControl {...control} onLongPress={hold} />
    </Box>
  );
}

/** The area a context menu belongs to: the secondary button opens the menu
 *  where it was pressed, and so does holding it, by touch, by mouse or with the
 *  remote's OK, which is a television's way to ask for a context menu. */
function Region({ lift = 'card', ...props }: Readonly<MenuRegionProps>) {
  const system = useSystemMenu();
  if (!system) {
    return <KitRegion {...props} />;
  }
  const { side: _side, ...control } = props;
  return (
    <SystemRegion system={system} lift={lift}>
      {(hold) => <HeldControl {...control} onLongPress={hold} delayLongPress={system.delay} />}
    </SystemRegion>
  );
}

export type { MenuHold, MenuRegionProps, MenuSide };
export { Region };
