import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';

export function RemoteHeader({ title }: Readonly<{ title: string }>) {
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
      <Box style={s.headerSpacer} />
    </Box>
  );
}

const sDefinition = styles({
  header: { row: true, align: 'center', gap: spacing.sm, py: spacing.sm },
  headerTitle: { ...type.heading, flex: true, color: 'text' },
  headerSpacer: { w: 26 },
});
