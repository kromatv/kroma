import { styles } from '@kromatv/ui/kit';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { PlaceableText } from '#site/components/placeable-text.component';
import type { Reference, RowView } from '#site/lib/views';

type Insert = ((value: string) => void) | undefined;

function ReferenceLine({
  reference,
  plural,
  onInsert,
}: Readonly<{ reference: Reference; plural: boolean; onInsert: Insert }>) {
  const { language, text } = reference;
  if (text === null) {
    return null;
  }
  return (
    <Row gap={6} align="flex-start">
      <Text variant="meta" color="textDim">
        {language.tag}
      </Text>
      <Box shrink={1} minW={0}>
        <PlaceableText
          text={text}
          look={{ variant: 'meta', color: 'textMuted', plural, onInsert }}
        />
      </Box>
    </Row>
  );
}

const s = styles({
  side: { gap: 6, grow: 1, shrink: 1, basis: 'auto', minW: 0, '@md': { basis: 0 } },
});

/** What a message says in the source, and in each other language that has it; `onInsert` makes their placeholders insert into the field. */
export function MessageSource({ row, onInsert }: Readonly<{ row: RowView; onInsert: Insert }>) {
  const plural = row.plural !== null;
  return (
    <Column style={s.side}>
      <PlaceableText text={row.source} look={{ plural, onInsert }} />
      {row.references.map((reference) => (
        <ReferenceLine
          key={reference.language.tag}
          reference={reference}
          plural={plural}
          onInsert={onInsert}
        />
      ))}
    </Column>
  );
}
