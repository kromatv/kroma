import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';

interface RemoteHeaderProps {
  title: string;
  children?: ReactNode;
}

/** The top of the remote: back, its `title`, and `children` at its end. */
export function RemoteHeader({ title, children }: Readonly<RemoteHeaderProps>) {
  const s = useStyles(sDefinition);
  const router = useRouter();

  return (
    <Box style={s.header}>
      <Pressable onPress={() => goBack(router)} hitSlop={12} accessibilityRole="button">
        <Icon name="chevron-down" size={26} thickness={2} />
      </Pressable>
      <Text lines={1} style={s.headerTitle}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

const sDefinition = styles({
  header: { row: true, align: 'center', gap: spacing.sm, py: spacing.sm },
  headerTitle: { ...type.heading, flex: true, color: 'text' },
});
