import { ListRow, type ListRowRootProps, Text } from '@kromatv/ui/kit';

interface ValueRowProps extends Pick<ListRowRootProps, 'chevron' | 'onPress'> {
  label: string;
  value: string;
  mono?: boolean;
}

/** One line of a settings list that says a value. With `onPress` it leads
 *  somewhere, and `chevron` says where when it is not another page. */
export function ValueRow({ label, value, mono, onPress, chevron }: Readonly<ValueRowProps>) {
  return (
    <ListRow.Root onPress={onPress} chevron={chevron ?? onPress !== undefined}>
      <ListRow.Label>{label}</ListRow.Label>
      <ListRow.Trailing shrink>
        <Text variant="meta" color="textDim" font={mono ? 'mono' : undefined} lines={1} shrink={1}>
          {value}
        </Text>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
