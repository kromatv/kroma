import { type ColorValue, Text } from '@kromatv/ui/kit';

/** One small line of prose, dimmed unless it has a colour of its own. Draws
 *  nothing without a text. */
export function MetaLine({
  text,
  color = 'textDim',
}: Readonly<{ text: string | null; color?: ColorValue }>) {
  return text ? (
    <Text variant="meta" color={color}>
      {text}
    </Text>
  ) : null;
}
