import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Icon } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';

/** Notes for translators, each beside its mark. */
export function TranslatorNotes({ notes }: Readonly<{ notes: readonly string[] }>) {
  if (notes.length === 0) {
    return null;
  }
  return (
    <Column gap={4} px={10} py={8} radius="md" bg="tint/4">
      {notes.map((note) => (
        <Row key={note} gap={8} align="flex-start">
          <Icon name="info-circle" size={15} color="textDim" />
          <Box shrink={1} minW={0}>
            <Text variant="meta" color="textMuted">
              {note}
            </Text>
          </Box>
        </Row>
      ))}
    </Column>
  );
}
