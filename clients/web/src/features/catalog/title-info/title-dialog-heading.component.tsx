import { useT } from '@kromatv/ui';
import { Box, IconButton, Row, Text } from '@kromatv/ui/kit';

/** What goes in the `<Dialog.Header>` of a dialog that changes one title: what
 * the dialog edits, the title's name, and a close button. */
export function TitleDialogHeading({
  overline,
  title,
  onClose,
}: Readonly<{ overline: string; title: string; onClose: () => void }>) {
  const t = useT();
  return (
    <Row between align="flex-start" gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="overline" color="white/40">
          {overline}
        </Text>
        <Text variant="title" mt={4} lines={1}>
          {title}
        </Text>
      </Box>
      <IconButton control="sm" icon="x" label={t('common.close')} onPress={onClose} />
    </Row>
  );
}
