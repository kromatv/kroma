import { NearbyTvs } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { Box, classes, SegmentGroup, Text, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CodeEntry } from '#web/features/accounts/code-entry.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { page } from '#web/shared/ui';

const ROADS = ['network', 'code'] as const;
type Road = (typeof ROADS)[number];

function RoadSwitch({ road, onChange }: Readonly<{ road: Road; onChange: (road: Road) => void }>) {
  const t = useT();
  return (
    <SegmentGroup.Root value={road} onValueChange={onChange} label={t('connect.title')} stretch>
      {ROADS.map((one) => (
        <SegmentGroup.Item key={one} value={one}>
          <SegmentGroup.Label>{t(`connect.mode.${one}`)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

function useRoadHint(road: Road): string {
  const t = useT();
  const { user } = useAuth();
  if (road === 'network') {
    return t('handoff.nearbySub');
  }
  return user ? t('connect.codePromptForUser', { name: user.username }) : t('connect.codePrompt');
}

/** Where a signed-in account lets a television in, by one of two roads at a
 * time. The televisions waiting on this network lead, because they ask nothing
 * of the reader; the code one shows works from anywhere, and leads when the
 * link carries it. */
export function ConnectPage({ code }: Readonly<{ code?: string }>) {
  const s = useStyles(page);
  const t = useT();
  const [road, setRoad] = useState<Road>(code ? 'code' : 'network');
  const hint = useRoadHint(road);
  return (
    <main className={classes(s.screen)}>
      <Box flex center px={24} py={64}>
        <Box w="100%" maxW={440} radius="xl" border="border" bg="surface1" p={32} gap={20}>
          <Text variant="subheading" accessibilityRole="header" textAlign="center">
            {t('connect.title')}
          </Text>
          <RoadSwitch road={road} onChange={setRoad} />
          <Text variant="meta" color="textMuted" textAlign="center">
            {hint}
          </Text>
          {road === 'network' ? <NearbyTvs /> : <CodeEntry initial={code ?? ''} />}
        </Box>
      </Box>
    </main>
  );
}
