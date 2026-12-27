import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

import { createContext, type ReactNode, useContext } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Focusable } from '#ui/components/atoms/focusable';

import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { SurfaceBand } from '#ui/lib/surface/surface-band.component';
import { SurfaceHead } from '#ui/lib/surface/surface-head.component';
import { useTDefault } from '#ui/services/i18n';

interface Shell {
  pad: number;
  step?: () => void;
}

const PAD = 24;
const BAND_Y = 20;

const ShellContext = createContext<Shell>({ pad: PAD });

const useShell = () => useContext(ShellContext);

interface DrawerBandProps {
  children?: ReactNode;
  /** Merged over the band's own padding, for the browser-only insets the kit's
   *  vocabulary has no spelling for (`env(safe-area-inset-top)`). */
  style?: StyleProp<ViewStyle>;
}

const bandOf = (pad: number, scope: StyleScope) =>
  sharedStyle(
    `drawer:band:${pad}`,
    {
      paddingHorizontal: pad,
      paddingVertical: BAND_Y,
      flexGrow: 1,
    },
    scope,
  );
/** The pinned top. A sheet nothing else closes gets a close button at its end. */
function Header({ children, style }: Readonly<DrawerBandProps>) {
  const { pad } = useShell();
  return (
    <SurfaceBand part="Drawer.Header">
      <Box shrink={0} px={pad} py={BAND_Y} style={style}>
        <SurfaceHead pad={{ x: pad, y: BAND_Y }}>{children}</SurfaceHead>
      </Box>
      <Divider />
    </SurfaceBand>
  );
}

/** The scrolling middle, and the only part of the sheet that scrolls. */
function Panel({ children, style }: Readonly<DrawerBandProps>) {
  const scope = useStyleScope();

  const { pad } = useShell();
  return (
    <SurfaceBand part="Drawer.Panel">
      <FocusScrollView style={[s.panel, style]} contentContainerStyle={bandOf(pad, scope)}>
        {children}
      </FocusScrollView>
    </SurfaceBand>
  );
}

/** The pinned bottom: a shelf for the sheet's actions. */
function Footer({ children, style }: Readonly<DrawerBandProps>) {
  const { pad } = useShell();
  return (
    <SurfaceBand part="Drawer.Footer">
      <Divider />
      <Box shrink={0} px={pad} py={BAND_Y} style={style}>
        {children}
      </Box>
    </SurfaceBand>
  );
}

/** The grip a sheet with `snapPoints` is moved by: one stop across the whole
 *  strip, and a press, a tap or OK steps the sheet to its next height, back to
 *  the first after the last. Renders nothing on a sheet with no snap points.
 *  Write it first in a `<Drawer.Header>`. */
function Handle() {
  const { step } = useShell();
  const t = useTDefault();
  if (!step) {
    return null;
  }
  return (
    <Focusable label={t('common.resize')} onPress={step} style={s.handle}>
      <Box style={s.grip} />
    </Focusable>
  );
}

const s = styles({
  panel: { shrink: 1 },
  handle: { center: true, h: 24, mt: -12, mb: 8, radius: 'md' },
  grip: { w: 48, h: 5, radius: 'circle', bg: 'tint/20' },
});

export type { DrawerBandProps, Shell };
export { Footer, Handle, Header, PAD, Panel, ShellContext };
