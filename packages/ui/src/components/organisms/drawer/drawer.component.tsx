import { useModalSurface } from '#ui/lib/overlay/modal-surface.hook';
import { SurfaceClose, type SurfaceCloseProps } from '#ui/lib/surface/surface-head.component';
import { Footer, Handle, Header, PAD, Panel } from './drawer-parts.component';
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

function Close(button: Readonly<SurfaceCloseProps>) {
  return <SurfaceClose {...button} />;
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
 * stay put behind a hairline. `Close` carries the Root's `onClose` and places
 * the way out in a header of your own; a sheet that says nothing about it gets
 * one at the end of its header. `Handle` steps a sheet with `snapPoints` to its
 * next height. A part is found
 * only as a DIRECT child of the Root, so a header built by a component of your
 * own is wrapped at the call site rather than returning `<Drawer.Header>`
 * itself.
 */
const Drawer = { Root, Header, Panel, Footer, Close, Handle };

export type { DrawerRootProps } from './drawer-props';
export type { DrawerSide } from './drawer-slide';
export { Drawer };
