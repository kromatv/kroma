import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import type { AnchorSide } from '#ui/lib/popup/place-beside';
import { type MenuPoint, useMenu } from './menu-context';

/** Which side of the point a context menu opens on. */
type MenuSide = AnchorSide;

interface MenuRegionProps {
  /** One stop for the keys, so nothing in it is pressable. */
  children: ReactNode;
  /** Which side of the point the menu opens on, flipped where there is no room. */
  side?: MenuSide;
  /** What a plain press does; holding the region opens the menu instead. */
  onPress?: () => void;
}

function pointAt({ x, y }: { x: number; y: number }, side: MenuSide): MenuPoint {
  return { box: { left: x, top: y, width: 0, height: 0 }, side };
}

/** The area a context menu belongs to: the secondary button opens the menu
 *  where it was pressed, and so does holding it, by touch, by mouse or with the
 *  remote's OK, which is a television's way to ask for a context menu. */
function Region({ children, side = 'bottom', onPress }: Readonly<MenuRegionProps>) {
  const { anchor, open, openAt } = useMenu('Region');
  return (
    <Box
      onContextMenu={(event) => {
        event.preventDefault();
        const { clientX, clientY } = event.nativeEvent;
        openAt(pointAt({ x: clientX, y: clientY }, side));
      }}
    >
      <Focusable
        ref={anchor}
        onPress={onPress}
        onLongPress={() => {
          if (!open) {
            openAt(null);
          }
        }}
      >
        {children}
      </Focusable>
    </Box>
  );
}

export type { MenuRegionProps, MenuSide };
export { Region };
