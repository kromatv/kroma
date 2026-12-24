import { type IconName, IconWell, ListRow, Text } from '@kromatv/ui/kit';

const ENDS = { page: true, sheet: 'selector', action: false } as const;

type RowEnd = keyof typeof ENDS;

interface SettingRowProps {
  icon: IconName;
  label: string;
  value?: string;
  ends?: RowEnd;
  onPress(): void;
}

/** A row of settings, on the account's pages, under the player and on the
 *  remote of a television: an amber-tinted glyph, the label, the value it
 *  holds, and the chevron of the page it opens, the selector of a picker for
 *  `ends="sheet"`, or nothing for one that acts at once (`ends="action"`). */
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
      chevron={ENDS[ends]}
    >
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
