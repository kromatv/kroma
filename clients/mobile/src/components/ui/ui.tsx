// Shared primitives for the mobile screens, re-exporting the controls and state
// views so every screen imports them from one place.

import { Box, ExpandableText as KitExpandableText, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';

export { SheetBackdrop, SheetBody, SheetTitle, sheetChrome, useSheetMinHeight } from './sheet';
export { SheetFlatList, SheetHeader, SheetModal, SheetTextInput } from './sheet-modal.component';
export type { SheetHandle } from './sheet-props';
export { ErrorBanner, ErrorView, Loading } from './states.component';

export function Screen({
  children,
  padded = true,
  style,
}: Readonly<{
  children: ReactNode;
  padded?: boolean;
  style?: ViewStyle;
}>) {
  const s = useStyles(sDefinition);

  const insets = useSafeAreaInsets();
  // In landscape the notch sits at the left edge, so the padding absorbs the
  // horizontal inset rather than stacking on top of it.
  const pad = padded ? spacing.md : 0;
  return (
    <Box
      style={[
        s.screen,
        {
          paddingTop: insets.top,
          paddingLeft: Math.max(insets.left, pad),
          paddingRight: Math.max(insets.right, pad),
        },
        style,
      ]}
    >
      {children}
    </Box>
  );
}

/** The kit's collapsed paragraph, bound to this app's i18n and reading style. */
export function ExpandableText({
  children,
  lines = 3,
  moreLabel,
}: Readonly<{ children: string; lines?: number; moreLabel?: string }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  return (
    <KitExpandableText
      lines={lines}
      moreLabel={moreLabel ?? t('content.moreInfo')}
      style={s.expandable}
    >
      {children}
    </KitExpandableText>
  );
}

/** A section's heading. `reason` is the quiet line under it saying why the
 *  section is offered. */
export function SectionTitle({
  children,
  reason,
}: Readonly<{ children: ReactNode; reason?: string | null }>) {
  const s = useStyles(sDefinition);

  // Section titles sit on full-bleed pages, so they clear the notch themselves.
  const gutters = useGutters();
  return (
    <Box style={[s.sectionHead, gutters.style]}>
      <Text style={s.sectionTitle}>{children}</Text>
      {reason ? (
        <Text lines={2} style={s.sectionReason}>
          {reason}
        </Text>
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  expandable: { ...type.body, color: 'textMuted', lineHeight: 22 },
  sectionHead: { gap: 2, mt: spacing.lg, mb: spacing.sm },
  sectionTitle: { ...type.section },
  sectionReason: { ...type.caption },
});
