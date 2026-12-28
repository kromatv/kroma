import { Icon, type IconName, ListRow } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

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
  const end = selected ? (
    <Icon name="check" size={20} thickness={2.4} color="accentText" />
  ) : (
    trailing
  );
  return (
    <ListRow.Root
      icon={icon}
      label={`${name}, ${detail}`}
      selected={selected}
      chevron={false}
      onPress={onPress}
    >
      <ListRow.Label>{name}</ListRow.Label>
      <ListRow.Hint lines={1}>{detail}</ListRow.Hint>
      {end ? <ListRow.Trailing>{end}</ListRow.Trailing> : null}
    </ListRow.Root>
  );
}
