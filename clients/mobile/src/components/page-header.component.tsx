// Shared page header: back chevron, optional centered title, optional right slot.
// The surrounding <Screen> already pads the top safe area (Dynamic Island /
// status bar), so the header adds only its own breathing room.

import { BackButton, Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';

export function PageHeader({ title, right }: Readonly<{ title?: string; right?: ReactNode }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const router = useRouter();
  return (
    <Box style={[s.header, { paddingTop: 6 }]}>
      <BackButton
        variant="ghost"
        diameter={40}
        hitSlop={12}
        label={t('common.back')}
        onPress={() => goBack(router)}
      />
      {title ? (
        <Text lines={1} style={s.title}>
          {title}
        </Text>
      ) : null}
      <Box style={s.side}>{right}</Box>
    </Box>
  );
}

const sDefinition = styles({
  header: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.sm,
    px: spacing.md,
    pb: spacing.sm,
  },
  side: { center: true, w: 40, h: 40 },
  title: { ...type.heading, flex: true, textAlign: 'center' },
});
