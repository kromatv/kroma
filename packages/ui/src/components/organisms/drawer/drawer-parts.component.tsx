import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// The sheet's three bands, and what the surface tells them: only the middle one
// scrolls, the other two stay put behind a hairline.

import { createContext, type ReactNode, useContext } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Focusable } from '#ui/components/atoms/focusable';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';

import { useStyles } from '#ui/core/styles';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { SurfaceBand } from '#ui/lib/surface/surface-band.component';
import { useTDefault } from '#ui/services/i18n';

interface Shell {
  pad: number;
  onClose?: () => void;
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

/** The pinned top of the sheet: it stays put while the panel scrolls under it. */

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
function Header({ children, style }: Readonly<DrawerBandProps>) {
  const { pad } = useShell();
  return (
    <SurfaceBand part="Drawer.Header">
      <Box shrink={0} px={pad} py={BAND_Y} style={style}>
        {children}
      </Box>
      <Divider />
    </SurfaceBand>
  );
}

/** The scrolling middle, and the only part of the sheet that scrolls. */
function Panel({ children, style }: Readonly<DrawerBandProps>) {
  const scope = useStyleScope();

  const s = useStyles(sDefinition);

  const { pad } = useShell();
  return (
    <SurfaceBand part="Drawer.Panel">
      <FocusScrollView
        style={[s.panel, style]}
        // Grows to the sheet's height so a short body can still pin something to
        // its bottom edge with `mt="auto"`, as the navigation sheets do.
        contentContainerStyle={bandOf(pad, scope)}
      >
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

/** Everything an icon button takes except what dismissing the sheet decides:
 *  the glyph, the accessible name and what pressing it does. */
type DrawerCloseProps = Omit<IconButtonProps, 'icon' | 'label' | 'onPress' | 'children'>;

/** The way out, wired to the Root's `onClose`. Renders nothing when the sheet
 *  cannot be dismissed, so a header composed by a caller needs no condition of
 *  its own. */
function Close({ variant = 'ghost', ...button }: Readonly<DrawerCloseProps>) {
  const { onClose } = useShell();
  const t = useTDefault();
  if (!onClose) {
    return null;
  }
  return (
    <IconButton
      {...button}
      variant={variant}
      icon="x"
      label={t('common.close')}
      onPress={onClose}
    />
  );
}

/** The grip a sheet with `snapPoints` is moved by: one stop across the whole
 *  strip, and a press, a tap or OK steps the sheet to its next height, back to
 *  the first after the last. Renders nothing on a sheet with no snap points.
 *  Write it first in a `<Drawer.Header>`. */
function Handle() {
  const s = useStyles(sDefinition);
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

const sDefinition = styles({
  panel: { shrink: 1 },
  handle: { center: true, h: 24, mt: -12, mb: 8, radius: 'md' },
  grip: { w: 48, h: 5, radius: 'circle', bg: 'tint/20' },
});

export type { DrawerBandProps, DrawerCloseProps, Shell };
export { Close, Footer, Handle, Header, PAD, Panel, ShellContext };
