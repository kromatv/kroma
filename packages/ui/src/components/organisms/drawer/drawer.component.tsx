// <Drawer>: the edge-anchored slide-in sheet (a detail inspector, an edit form,
// the phone nav), on all four targets. The same overlay contract as <Dialog> -
// portalled, scroll-locked, focus-locked behind, Esc/Back and outside-press
// dismiss - but anchored to a side, with its own enter/exit slide. The panel
// stays mounted while `open` is false until the exit has played, so callers
// just flip `open`.

import { useModalSurface } from '#ui/lib/overlay/modal-surface.hook';
import { Close, Footer, Handle, Header, PAD, Panel } from './drawer-parts.component';
import type { DrawerRootProps } from './drawer-props';
import { useSlide } from './drawer-slide';
import { useSnap } from './drawer-snap';
import { DrawerSurface } from './drawer-surface.component';

function Root({
  open,
  onClose,
  title,
  side = 'end',
  width = 'md',
  height,
  fullBelow = 0,
  floating = false,
  panelStyle,
  pad = PAD,
  children,
  ...snap
}: Readonly<DrawerRootProps>) {
  const { resting, step } = useSnap(snap);
  const { mounted, shown } = useSlide(open);
  const sheet = { title, side, width, fullBelow, floating, panelStyle, pad, onClose, step, shown };
  return useModalSurface({ open, mounted, onClose, animationType: 'none' }, (hold) => (
    <DrawerSurface {...sheet} {...hold} height={resting ?? height}>
      {children}
    </DrawerSurface>
  ));
}

/**
 * The edge-anchored sheet. `title` names it to assistive tech and draws the
 * ordinary header; the parts arrange a sheet that needs a header of its own:
 *
 * ```tsx
 * <Drawer.Root open={open} onClose={close} title="Edit registry">…</Drawer.Root>
 *
 * <Drawer.Root open={open} onClose={close} title="Edit registry">
 *   <Drawer.Header>
 *     <Row between>
 *       <Text variant="h2">Edit registry</Text>
 *       <Drawer.Close />
 *     </Row>
 *   </Drawer.Header>
 *   <Drawer.Panel>…</Drawer.Panel>
 *   <Drawer.Footer>…</Drawer.Footer>
 * </Drawer.Root>
 * ```
 *
 * Either way only `Panel` scrolls, through a `ScrollView` that works on a
 * television and a phone as well as in a browser; the header and the footer
 * stay put behind a hairline. `Close` carries the Root's `onClose`, so a header
 * of your own keeps the way out the default one draws, and `Handle` steps a
 * sheet with `snapPoints` to its next height. A part is found
 * only as a DIRECT child of the Root, so a header built by a component of your
 * own is wrapped at the call site rather than returning `<Drawer.Header>`
 * itself.
 */
const Drawer = { Root, Header, Panel, Footer, Close, Handle };

export type { DrawerRootProps } from './drawer-props';
export type { DrawerSide } from './drawer-slide';
export { Drawer };
