import { useT } from '@kromatv/ui';
import { Box, IconButton, Row, Text } from '@kromatv/ui/kit';

/** Names the title a report is about, across from the button that closes it. */
export function ReportHeading({
  title,
  onClose,
}: Readonly<{ title: string; onClose: () => void }>) {
  const t = useT();
  return (
    <Row between align="flex-start" gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="overline" color="white/40">
          {t('report.title')}
        </Text>
        <Text variant="title" mt={4} lines={1}>
          {title}
        </Text>
      </Box>
      <IconButton control="sm" icon="x" label={t('common.close')} onPress={onClose} />
    </Row>
  );
}
