import { useT } from '@kromatv/ui';
import { activeTheme, Box, color, Text, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { IconCheck } from '@tabler/icons-react';

/** Thanks the person once their report has reached the server. */
export function ReportSent() {
  const scope = useStyleScope();
  useThemeVersion();
  const t = useT();
  return (
    <Box align="center" gap={16} py={32}>
      <Box center w={56} h={56} radius="circle" bg="success/15">
        <IconCheck size={30} stroke={2.4} color={color('success', activeTheme(scope.theme))} />
      </Box>
      <Text variant="label" color="white/85" textAlign="center">
        {t('report.sent')}
      </Text>
    </Box>
  );
}
