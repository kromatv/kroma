import { useFormat } from '@kromatv/module-sdk';
import { type ColorValue, styles, Text, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({ tabular: { fontVariant: ['tabular-nums'] } });

/** A byte count in the figures that line up down a list. */
export function ContentsSize({ bytes, color }: Readonly<{ bytes: number; color: ColorValue }>) {
  const s = useStyles(sDefinition);
  const fmt = useFormat();
  return (
    <Text variant="meta" color={color} shrink={0} style={s.tabular}>
      {fmt.bytes(bytes)}
    </Text>
  );
}
