import { Icon, type IconName, IconWell, ListRow, Text } from '@kromatv/ui/kit';

type RowEnd = 'page' | 'sheet';

interface ProfileRowProps {
  icon: IconName;
  label: string;
  value?: string;
  ends?: RowEnd;
  onPress(): void;
}

/** A row of the account tab and its pages, the console menu's look: an
 *  amber-tinted glyph, the label, the value it holds, and the chevron of the
 *  page it opens or, for `ends="sheet"`, the selector of a picker. */
export function ProfileRow({
  icon,
  label,
  value,
  ends = 'page',
  onPress,
}: Readonly<ProfileRowProps>) {
  return (
    <ListRow.Root onPress={onPress} chevron={ends === 'page'}>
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
