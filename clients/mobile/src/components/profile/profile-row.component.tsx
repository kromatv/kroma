import { type IconName, IconWell, ListRow, Text } from '@kromatv/ui/kit';

const ENDS = { page: true, sheet: 'selector' } as const;

type RowEnd = keyof typeof ENDS;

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
    <ListRow.Root onPress={onPress} chevron={ENDS[ends]}>
      <ListRow.Leading>
        <IconWell name={icon} size="sm" tone="accent" />
      </ListRow.Leading>
      <ListRow.Label>{label}</ListRow.Label>
      {value ? (
        <ListRow.Trailing shrink>
          <Text variant="meta" color="textDim" lines={1}>
            {value}
          </Text>
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
