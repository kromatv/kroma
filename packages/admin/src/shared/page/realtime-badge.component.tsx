// The "live" chip a realtime console page pins beside its title, written inside
// <PageHeader.Actions>.

import { useT } from '@kromatv/ui';
import { Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { PillDot } from '#admin/shared/pills/pill.component';

export function RealtimeBadge() {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  return (
    <Row shrink={0} gap={PAD_GAP} px={PAD} py={8} radius="pill" bg="surface1" border="border">
      <PillDot tone="accent" size={7} pulse />
      <Text variant="meta" color="textMuted">
        {t(phone ? 'admin.realtime' : 'nav.realtimeActivity')}
      </Text>
    </Row>
  );
}

const PAD = { base: 12, md: 16 } as const;
const PAD_GAP = { base: 6, md: 10 } as const;
