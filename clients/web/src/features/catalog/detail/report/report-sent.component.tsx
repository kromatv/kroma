import { useT } from '@kromatv/ui';
import { Box, Icon, Text } from '@kromatv/ui/kit';

/** Thanks the person once their report has reached the server. */
export function ReportSent() {
  const t = useT();
  return (
    <Box align="center" gap={16} py={32}>
      <Box center w={56} h={56} radius="circle" bg="success/15">
        <Icon name="check" size={30} thickness={2.4} color="success" />
      </Box>
      <Text variant="label" color="white/85" textAlign="center">
        {t('report.sent')}
      </Text>
    </Box>
  );
}
