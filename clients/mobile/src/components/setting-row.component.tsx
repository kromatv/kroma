import { Icon, type IconName, IconWell, ListRow, Text } from '@kromatv/ui/kit';

type RowEnd = 'page' | 'sheet' | 'action';

interface SettingRowProps {
  icon: IconName;
  label: string;
  value?: string;
  ends?: RowEnd;
  onPress(): void;
}

/** A row of settings, on the account's pages, under the player and on the
 *  remote of a television: an
 *  amber-tinted glyph, the label, the value it holds, and the chevron of the
 *  page it opens, the selector of a picker for `ends="sheet"`, or nothing for
 *  one that acts at once (`ends="action"`). */
export function SettingRow({
  icon,
  label,
  value,
  ends = 'page',
  onPress,
}: Readonly<SettingRowProps>) {
  return (
    <ListRow.Root
      label={value ? `${label}: ${value}` : label}
      onPress={onPress}
      chevron={ends === 'page'}
    >
      <ListRow.Leading>
        <IconWell name={icon} size="sm" tone="accent" />
      </ListRow.Leading>
      <ListRow.Label>{label}</ListRow.Label>
      <ListRow.Trailing shrink>
        {value ? (
          <Text variant="meta" color="textDim" lines={1}>
            {value}
          </Text>
        ) : null}
        {ends === 'sheet' ? <Icon name="selector" size={16} color="textDim" /> : null}
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
