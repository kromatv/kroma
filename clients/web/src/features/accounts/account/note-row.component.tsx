import { type ColorValue, ListRow, Text } from '@kromatv/ui/kit';

interface NoteRowProps {
  text: string;
  color?: ColorValue;
}

/** A row of a settings card that only says something: why the list under it is
 * empty, or what went wrong. */
export function NoteRow({ text, color = 'textMuted' }: Readonly<NoteRowProps>) {
  return (
    <ListRow.Root>
      <Text variant="meta" color={color}>
        {text}
      </Text>
    </ListRow.Root>
  );
}
