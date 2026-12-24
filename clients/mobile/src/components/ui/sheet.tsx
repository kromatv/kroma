import { Box, resolveStyles, type StyleScope, styles, Text, useStyles } from '@kromatv/ui/kit';

// The chrome every drawer in the app is drawn in.

import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetView,
} from '@gorhom/bottom-sheet';

import { createContext, type ReactNode, use, useMemo } from 'react';
import { type StyleProp, StyleSheet, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, type } from '#mobile/lib/theme';

const MIN_HEIGHT = 320;

const MIN_SHARE = 0.42;

export function useSheetMinHeight(): number {
  const { height } = useWindowDimensions();
  return Math.min(MIN_HEIGHT, Math.round(height * MIN_SHARE));
}

/** What draws the sheet around its parts: our own drawer, the system's sheet,
 *  or the dialog of a wide window. Only the drawer needs lists, fields and a
 *  floor of its own. */
export type SheetFrame = 'drawer' | 'system' | 'dialog';

export const SheetFrameContext = createContext<SheetFrame>('drawer');

export function SheetBackdrop(props: Readonly<BottomSheetBackdropProps>) {
  return <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />;
}

/**
 * The style must stay flattened: `<BottomSheetView>` passes an array to
 * `StyleSheet.compose`, which takes two arguments and silently drops a third:
 * the caller's `style` override.
 */
export function SheetBody(props: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const Body = BODIES[use(SheetFrameContext)];
  return <Body {...props} />;
}

const BODIES = { drawer: DrawerBody, system: SystemBody, dialog: DialogBody };

function SystemBody({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  return (
    <Box style={[s.body, s.underGrabber, { paddingBottom: insets.bottom + spacing.sm }, style]}>
      {children}
    </Box>
  );
}

function DialogBody({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const s = useStyles(sDefinition);
  return <Box style={[s.body, style]}>{children}</Box>;
}

function DrawerBody({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const s = useStyles(sDefinition);

  const insets = useSafeAreaInsets();
  const minHeight = useSheetMinHeight();
  const body = useMemo(
    () =>
      StyleSheet.flatten([s.body, { minHeight, paddingBottom: insets.bottom + spacing.md }, style]),
    [minHeight, insets.bottom, style, s.body],
  );
  return <BottomSheetView style={body}>{children}</BottomSheetView>;
}

export function SheetTitle({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);

  return <Text style={s.title}>{children}</Text>;
}

const sDefinition = styles({
  surface: { bg: 'surface2', borderTopStartRadius: radius.xl, borderTopEndRadius: radius.xl },
  grabber: { w: 40, bg: 'textDim' },
  body: { px: spacing.md, pt: spacing.sm },
  underGrabber: { pt: spacing.lg },
  title: { ...type.title, mb: spacing.md, color: 'text' },
});

/** The backdrop, surface and grabber every drawer spreads onto its modal.
 *  Called during render, so the surface follows the active ground. */
export function sheetChrome(scope: StyleScope) {
  return {
    backdropComponent: SheetBackdrop,
    backgroundStyle: resolveStyles(sDefinition, scope).surface,
    handleIndicatorStyle: resolveStyles(sDefinition, scope).grabber,
  };
}
