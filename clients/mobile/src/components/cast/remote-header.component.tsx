import { Box, IconButton, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';
import { HEADER_BUTTON } from '#mobile/player/player-buttons';

interface RemoteHeaderProps {
  title: string;
  children?: ReactNode;
}

/** The top of the remote: back, its `title`, and `children` at its end. */
export function RemoteHeader({ title, children }: Readonly<RemoteHeaderProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();

  return (
    <Box style={s.header}>
      <IconButton
        {...HEADER_BUTTON}
        icon="chevron-down"
        glyph={24}
        label={t('common.back')}
        onPress={() => goBack(router)}
      />
      <Text lines={1} style={s.headerTitle}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

const sDefinition = styles({
  header: { row: true, align: 'center', py: spacing.xs, mx: spacing.xs - spacing.md },
  headerTitle: { ...type.heading, flex: true, color: 'text' },
});
