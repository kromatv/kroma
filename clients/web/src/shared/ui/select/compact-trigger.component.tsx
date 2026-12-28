import { Icon, type IconName, Select, styles, useBreakpoint } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';

const s = styles({ folded: { px: 10, gap: 4 } });

export interface CompactTriggerProps {
  icon: IconName;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A select trigger that folds to its icon on a phone, so a row of filters
 * holds one line; the select's label and its pick stay its accessible name.
 * `active` paints the icon in the accent while a filter is set. `style`
 * applies from a tablet up. */
export function CompactTrigger({ icon, active = false, style }: Readonly<CompactTriggerProps>) {
  const phone = useBreakpoint() === 'base';
  return (
    <Select.Trigger size="sm" style={phone ? s.folded : style}>
      {phone ? (
        <Icon name={icon} size={18} color={active ? 'accent' : 'textMuted'} />
      ) : (
        <Select.Value />
      )}
    </Select.Trigger>
  );
}
