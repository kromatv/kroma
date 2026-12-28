import { Box, Icon, type IconName, ListRow, SwitchFace, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { SheetClose } from '#mobile/components/ui';
import { colors, spacing, type } from '#mobile/lib/theme';

interface MenuRowProps {
  icon: IconName;
  label: string;
  value?: string;
  onPress(): void;
}

/** One setting of the player: what it is on, and the way to its own view. */
export function MenuRow({ icon, label, value, onPress }: Readonly<MenuRowProps>) {
  return (
    <ListRow.Root icon={icon} onPress={onPress}>
      <ListRow.Label>{label}</ListRow.Label>
      {value ? <ListRow.Hint lines={1}>{value}</ListRow.Hint> : null}
    </ListRow.Root>
  );
}

interface SwitchRowProps {
  icon: IconName;
  label: string;
  checked: boolean;
  onPress(): void;
}

/** One setting of the player that is on or off, the whole row its switch. */
export function SwitchRow({ icon, label, checked, onPress }: Readonly<SwitchRowProps>) {
  return (
    <ListRow.Root
      icon={icon}
      role="switch"
      aria-checked={checked}
      checked={checked}
      chevron={false}
      onPress={onPress}
    >
      <ListRow.Label>{label}</ListRow.Label>
      <ListRow.Trailing>
        <SwitchFace checked={checked} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

export function SubHeader({ title, onBack }: Readonly<{ title: string; onBack(): void }>) {
  return (
    <Box style={s.head}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        style={({ pressed }) => [s.subHeader, pressed && { opacity: 0.7 }]}
      >
        <Icon name="chevron-left" size={20} thickness={2.4} color={colors.text} />
        <Text style={s.subTitle}>{title}</Text>
      </Pressable>
      <SheetClose />
    </Box>
  );
}

export function ChipGroup({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <Box style={s.chipGroup}>
      <Text style={s.group}>{label}</Text>
      <Box style={s.chipRow}>{children}</Box>
    </Box>
  );
}

const s = styles({
  head: { row: true, align: 'center', mb: spacing.xs, pe: spacing.sm },
  subHeader: { row: true, flex: true, align: 'center', gap: 8, px: spacing.sm, py: 10 },
  subTitle: { ...type.section, color: 'text' },
  group: {
    ...type.small,
    mb: spacing.xs,
    color: 'accent',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  chipGroup: { px: spacing.sm, mb: spacing.md },
  chipRow: { row: true, wrap: true, align: 'center', gap: 8 },
});
