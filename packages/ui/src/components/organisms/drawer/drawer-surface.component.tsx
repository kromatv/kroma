import { type ReactNode, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Box, Row } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles, useStyleScope } from '#ui/core';
import { useFocusNav } from '#ui/lib/focus/focus-nav.hook';
import { DismissBackdrop } from '#ui/lib/overlay/dismiss-backdrop.component';
import { type FocusHold, HeldFocus } from '#ui/lib/overlay/held-focus.component';
import { PlacedBands } from '#ui/lib/surface/surface-band.component';
import { surfaceBands } from '#ui/lib/surface/surface-bands';
import { SurfaceClose } from '#ui/lib/surface/surface-head.component';
import { WayOutScope } from '#ui/lib/surface/way-out';
import { edgeOf, type SheetAsk, useSheetFrame } from './drawer-frame';
import { Footer, Header, Panel, type Shell, ShellContext } from './drawer-parts.component';
import type { DrawerRootProps } from './drawer-props';
import { FADE, SlidePanel } from './drawer-slide';

const FOCUS_SCOPE = { focusScope: '' } as const;

function Scrim({ shown, onClose }: Readonly<{ shown: boolean; onClose?: () => void }>) {
  return (
    <Box
      style={[StyleSheet.absoluteFill, s.scrim, FADE, shown ? s.scrimActive : s.scrimInert]}
      opacity={shown ? 1 : 0}
    >
      <DismissBackdrop onPress={onClose} />
    </Box>
  );
}

function TitleBand({ title }: Readonly<{ title: string }>) {
  return (
    <Header>
      <Row between gap={12}>
        <Text variant="h2" accessibilityRole="header">
          {title}
        </Text>
        <SurfaceClose />
      </Row>
    </Header>
  );
}

function Bands({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const parts = { header: Header, panel: Panel, footer: Footer };
  const { header, panel, footer, loose, unplaced } = surfaceBands(children, parts);
  return (
    <PlacedBands surface="Drawer" unplaced={unplaced}>
      {header ?? <TitleBand title={title} />}
      {panel ?? <Panel>{loose}</Panel>}
      {footer}
    </PlacedBands>
  );
}

interface SheetProps extends SheetAsk, Shell, Pick<DrawerRootProps, 'title' | 'panelStyle'> {
  shown: boolean;
  children: ReactNode;
}

type DrawerSurfaceProps = SheetProps & FocusHold & Pick<DrawerRootProps, 'onClose'>;

function Sheet({ title, panelStyle, shown, children, ...asked }: Readonly<SheetProps>) {
  const scope = useStyleScope();
  const { side, pad, step } = asked;
  const { frame, inset, safe } = useSheetFrame(asked, scope);
  const shell = useMemo<Shell>(() => ({ pad, step }), [pad, step]);
  return (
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
          <Bands title={title}>{children}</Bands>
        </ShellContext>
      </Box>
    </SlidePanel>
  );
}

/** The sheet over its scrim. Apart from the Root so that `useFocusNav` mounts
 *  WITH it, arming the press guard and moving the focus in as a screen
 *  transition would. */
export function DrawerSurface({
  trapped,
  bridge,
  onClose,
  ...sheet
}: Readonly<DrawerSurfaceProps>) {
  useFocusNav({ onBack: onClose });
  return (
    <HeldFocus trapped={trapped} bridge={bridge}>
      <Box flex style={s.fill}>
        <Scrim shown={sheet.shown} onClose={onClose} />
        <WayOutScope onClose={onClose}>
          <Sheet {...sheet} />
        </WayOutScope>
      </Box>
    </HeldFocus>
  );
}

const s = styles({
  fill: { flex: true },
  scrim: { bg: 'overlay' },
  scrimActive: { pointerEvents: 'auto' },
  scrimInert: { pointerEvents: 'none' },
});
