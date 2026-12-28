import { Box, resolveStyles, type StyleScope, styles, Text } from '@kromatv/ui/kit';

import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetView,
} from '@gorhom/bottom-sheet';

import { createContext, type ReactNode, use, useMemo } from 'react';
import { type StyleProp, StyleSheet, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';
import { SheetClose, useSpokenClose } from './sheet-close.component';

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
  const t = useT();
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={0.6}
      accessibilityLabel={t('common.close')}
      accessibilityHint=""
    />
  );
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
  return <Box style={[s.body, s.underGrabber, style]}>{children}</Box>;
}

function DialogBody({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  return <Box style={[s.body, style]}>{children}</Box>;
}

function DrawerBody({
  children,
  style,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle> }>) {
  const insets = useSafeAreaInsets();
  const minHeight = useSheetMinHeight();
  const body = useMemo(
    () =>
      StyleSheet.flatten([s.body, { minHeight, paddingBottom: insets.bottom + spacing.md }, style]),
    [minHeight, insets.bottom, style],
  );
  return <BottomSheetView style={body}>{children}</BottomSheetView>;
}

/** A sheet's name, with a button that closes it at its end where no finger
 *  slides the sheet away. */
export function SheetTitle({ children }: Readonly<{ children: ReactNode }>) {
  const spokenClose = useSpokenClose();
  return (
    <Box style={s.head} {...spokenClose}>
      <Text style={s.title}>{children}</Text>
      <SheetClose />
    </Box>
  );
}

const s = styles({
  surface: { bg: 'surface2', borderTopStartRadius: radius.xl, borderTopEndRadius: radius.xl },
  grabber: { w: 40, bg: 'textDim' },
  body: { px: spacing.md, pt: spacing.sm },
  underGrabber: { pt: spacing.lg, pb: spacing.sm },
  head: { row: true, align: 'center', gap: spacing.sm, mb: spacing.md },
  title: { ...type.title, flex: true, color: 'text' },
});

/** The backdrop, surface and grabber every drawer spreads onto its modal.
 *  Called during render, so the surface follows the active ground. */
export function sheetChrome(scope: StyleScope) {
  return {
    backdropComponent: SheetBackdrop,
    backgroundStyle: resolveStyles(s, scope).surface,
    handleIndicatorStyle: resolveStyles(s, scope).grabber,
  };
}
