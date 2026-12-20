import { Box, Icon, type IconName, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { radius, spacing, type } from '#mobile/lib/theme';

interface DeviceRowProps {
  icon: IconName;
  name: string;
  detail: string;
  selected: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
}

/** One screen in the device list: its glyph, its name, what it is doing, and a
 *  check on the one being driven. Without `onPress` it takes no press, for a
 *  row whose control is drawn over it. */
export function DeviceRow(props: Readonly<DeviceRowProps>) {
  const { icon, name, detail, selected, trailing, onPress } = props;
  const s = useStyles(sDefinition);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Icon name={icon} size={24} thickness={1.8} color={selected ? 'accentText' : 'text'} />
      <Box style={s.rowText}>
        <Text lines={1} style={[s.rowName, selected && s.rowNameActive]}>
          {name}
        </Text>
        <Text lines={1} style={s.rowDetail}>
          {detail}
        </Text>
      </Box>
      {selected ? <Icon name="check" size={20} thickness={2.4} color="accentText" /> : trailing}
    </Pressable>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: spacing.sm, minH: 56, px: spacing.sm, radius: radius.md },
  rowText: { flex: true },
  rowName: { ...type.body, color: 'text', fontWeight: '600' },
  rowNameActive: { color: 'accentText' },
  rowDetail: { ...type.caption, color: 'textMuted' },
});
