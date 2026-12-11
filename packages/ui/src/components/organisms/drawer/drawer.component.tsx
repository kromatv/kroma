import { styles, useStyleScope } from '#ui/core';

// <Drawer>: the edge-anchored slide-in sheet (a detail inspector, an edit form,
// the phone nav), on all four targets. The same overlay contract as <Dialog> -
// portalled, scroll-locked, focus-locked behind, Esc/Back and outside-press
// dismiss - but anchored to a side, with its own enter/exit slide. The panel
// stays mounted while `open` is false until the exit has played, so callers
// just flip `open`.

import { type ReactNode, useMemo } from 'react';
import { Modal, StyleSheet, useWindowDimensions, type ViewStyle } from 'react-native';
import { Box, Row } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';

import { useStyles } from '#ui/core/styles';
import { DismissBackdrop } from '#ui/lib/dismiss-backdrop.component';
import { useFocusNav } from '#ui/lib/focus-nav.hook';
import { useInsideFocusScope } from '#ui/lib/focus-presence';
import { FocusScope, useLockFocusBehind } from '#ui/lib/focus-scope.component';
import { useModalPortalRepair } from '#ui/lib/modal-portal.hook';
import { useOverlay, useOverlayHost } from '#ui/lib/overlay-host.component';
import { useSafeInsets } from '#ui/lib/safe-insets';
import { ScopeCarrier } from '#ui/lib/scope-carrier.component';
import { PlacedBands } from '#ui/lib/surface-band.component';
import { useScrollLock } from '#ui/lib/scroll-lock';
import { surfaceBands } from '#ui/lib/surface-bands';
import { type SurfaceWidth, surfaceGutter } from '#ui/lib/surface-shell';
import { edgeOf, safeEdgeOf, sheetFrame } from './drawer-frame';
import { type SnapProps, useSnap } from './drawer-snap';
import {
  Close,
  Footer,
  Handle,
  Header,
  PAD,
  Panel,
  type Shell,
  ShellContext,
} from './drawer-parts.component';
import { type DrawerSide, FADE, SlidePanel, useSlide } from './drawer-slide';

interface DrawerRootProps extends SnapProps {
  open: boolean;
  onClose?: () => void;
  /** The sheet's accessible name, and the title of the header the Root draws
   *  when no <Drawer.Header> was composed. */
  title: string;
  /** The edge it slides in from, `end` by default: the right in a left-to-right
   *  language. A `top` or `bottom` sheet spans the window's width. */
  side?: DrawerSide;
  /** A side sheet's step on the kit's width ladder, named for the densest thing
   *  it holds rather than measured in pixels. See `SURFACE_WIDTH`. */
  width?: SurfaceWidth;
  /** A `top` or `bottom` sheet's height in px, held under the window's. Without
   *  it the sheet is as tall as its content. Ignored on a side. */
  height?: number;
  /** Heights a `top` or `bottom` sheet rests at, in px, smallest first. A
   *  `<Drawer.Handle>` steps between them, and they win over `height`. */
  snapPoints?: readonly number[];
  /** The height the sheet rests at, one of `snapPoints`: the first by default. */
  snapPoint?: number;
  defaultSnapPoint?: number;
  /** Viewport width under which the panel takes the whole screen (the phone
   *  nav sheet). 0 keeps the fixed width everywhere. */
  fullBelow?: number;
  /** Held off the screen's edges with every corner rounded; ignored under `fullBelow`. */
  floating?: boolean;
  /** Surface overrides (a nav sheet's darker fill), merged over the panel. */
  panelStyle?: ViewStyle;
  /** Horizontal padding shared by the three bands. 0 hands the surface to
   *  content that owns its own layout (a navigation sheet). */
  pad?: number;
  /** The sheet's bands: a `<Drawer.Header>`, a `<Drawer.Panel>` and a
   *  `<Drawer.Footer>`, each optional. Anything else is the panel's content. */
  children?: ReactNode;
}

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
  useModalPortalRepair(mounted);
  useScrollLock(mounted);
  // The lock has to reach the navigator the drawer was opened FROM, so it is
  // called here rather than in the surface.
  useLockFocusBehind(open);
  const navigated = useInsideFocusScope();
  const hosted = useOverlayHost();
  const surface = mounted ? (
    <DrawerSurface
      onClose={onClose}
      title={title}
      side={side}
      width={width}
      height={resting ?? height}
      step={step}
      fullBelow={fullBelow}
      floating={floating}
      panelStyle={panelStyle}
      pad={pad}
      shown={shown}
      trapped={navigated}
      bridge={!hosted}
    >
      {children}
    </DrawerSurface>
  ) : null;
  useOverlay(surface);
  if (!mounted || hosted) {
    return null;
  }
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <ScopeCarrier>{surface}</ScopeCarrier>
    </Modal>
  );
}

// Split out so `useFocusNav` mounts WITH the panel, arming the press guard and
// moving focus in exactly as a screen transition would (see <Dialog>).
function DrawerSurface({
  onClose,
  title,
  side,
  width,
  height,
  step,
  fullBelow,
  floating,
  panelStyle,
  pad,
  shown,
  trapped,
  bridge,
  children,
}: Readonly<
  Omit<DrawerRootProps, 'open' | keyof SnapProps> & {
    step: (() => void) | undefined;
    side: DrawerSide;
    width: SurfaceWidth;
    fullBelow: number;
    floating: boolean;
    pad: number;
    shown: boolean;
    trapped: boolean;
    bridge: boolean;
  }
>) {
  const scope = useStyleScope();

  const s = useStyles(sDefinition);

  useFocusNav({ onBack: onClose });
  const window = useWindowDimensions();
  const full = fullBelow > 0 && window.width < fullBelow;
  const inset = floating && !full ? surfaceGutter(window.width) : 0;
  const frame = sheetFrame({ side, width, height, full, inset, window });
  const safe = safeEdgeOf({ side, inset, insets: useSafeInsets() }, scope);
  const shell = useMemo<Shell>(() => ({ pad, onClose, step }), [pad, onClose, step]);

  const {
    header: headerPart,
    panel: panelPart,
    footer: footerPart,
    loose,
    unplaced,
  } = surfaceBands(children, { header: Header, panel: Panel, footer: Footer });

  const panel = (
    <Box flex style={s.fill}>
      <Box
        style={[StyleSheet.absoluteFill, s.scrim, FADE, shown ? s.scrimActive : s.scrimInert]}
        opacity={shown ? 1 : 0}
      >
        <DismissBackdrop onPress={onClose} />
      </Box>
      <SlidePanel shown={shown} side={side} distance={frame.distance} inset={inset}>
        <Box
          flex={frame.fills}
          w={frame.width}
          h={frame.height}
          maxW="100%"
          maxH={frame.maxHeight}
          bg={inset ? 'surface2' : 'surface1'}
          style={[edgeOf(side, inset, scope), safe, panelStyle]}
          role="dialog"
          aria-modal
          accessibilityLabel={title}
          dataSet={FOCUS_SCOPE}
        >
          <ShellContext value={shell}>
            <PlacedBands surface="Drawer" unplaced={unplaced}>
              {headerPart ?? defaultHeader(title)}
              {panelPart ?? <Panel>{loose}</Panel>}
              {footerPart}
            </PlacedBands>
          </ShellContext>
        </Box>
      </SlidePanel>
    </Box>
  );
  return trapped ? (
    <FocusScope style={s.fill} bridge={bridge}>
      {panel}
    </FocusScope>
  ) : (
    panel
  );
}

function defaultHeader(title: string): ReactNode {
  return (
    <Header>
      <Row between gap={12}>
        <Text variant="h2" accessibilityRole="header">
          {title}
        </Text>
        <Close />
      </Row>
    </Header>
  );
}

const FOCUS_SCOPE = { focusScope: '' } as const;

const sDefinition = styles({
  fill: { flex: true },
  scrim: { bg: 'overlay' },
  scrimActive: { pointerEvents: 'auto' },
  scrimInert: { pointerEvents: 'none' },
});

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

export type { DrawerRootProps, DrawerSide };
export { Drawer };
