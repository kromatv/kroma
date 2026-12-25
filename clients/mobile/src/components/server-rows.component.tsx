import { Box, ListRow, Spinner, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { spacing, type } from '#mobile/lib/theme';

/** The card the rows stack in. */
export const ServerList = ListRow.Group;

export function ServerRow({
  name,
  host,
  icon,
  disabled,
  dimmed,
  onPress,
}: Readonly<{
  name: string;
  host?: string | null;
  icon?: ReactNode;
  disabled?: boolean;
  dimmed?: boolean;
  onPress(): void;
}>) {
  return (
    <ListRow.Root
      size="sm"
      disabled={disabled}
      onPress={onPress}
      style={dimmed ? s.dimmed : undefined}
    >
      <ListRow.Label>{name}</ListRow.Label>
      {host ? <ListRow.Hint>{host}</ListRow.Hint> : null}
      <ListRow.Leading>{icon}</ListRow.Leading>
    </ListRow.Root>
  );
}

/** Uppercase section header; `loading` appends a small spinner (live scan). */
export function ServerSectionHeader({
  title,
  loading,
}: Readonly<{ title: string; loading?: boolean }>) {
  return (
    <Box style={s.sectionHeader}>
      <Text style={s.sectionTitle}>{title}</Text>
      {loading ? <Spinner size={18} color="textDim" /> : null}
    </Box>
  );
}

export function ServerSectionHint({ children }: Readonly<{ children: string }>) {
  return <Text style={s.sectionHint}>{children}</Text>;
}

const s = styles({
  dimmed: { opacity: 0.5 },
  sectionHeader: { row: true, align: 'center', gap: 10, px: spacing.xs },
  sectionTitle: { ...type.small, textTransform: 'uppercase', letterSpacing: 1.2 },
  sectionHint: { ...type.small, px: spacing.xs },
});
