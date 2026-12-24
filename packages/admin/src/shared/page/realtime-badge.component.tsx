import { useT } from '@kromatv/ui';
import { Row, Text } from '@kromatv/ui/kit';
import { PillDot } from '#admin/shared/pills/pill.component';

/** The chip beside the title of a page that follows the server by itself. */
export function RealtimeBadge() {
  const t = useT();
  return (
    <Row shrink={0} gap={10} px={16} py={8} radius="pill" bg="surface1" border="border">
      <PillDot tone="accent" size={7} pulse />
      <Text variant="meta" color="textMuted">
        {t('nav.realtimeActivity')}
      </Text>
    </Row>
  );
}
