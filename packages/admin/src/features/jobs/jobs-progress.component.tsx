import { TABULAR } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Icon, Progress, Row, Text } from '@kromatv/ui/kit';
import type { JobProgressCount } from '#admin/features/jobs/jobs-state';

/** How far a running job is, or only that it runs while its total is unknown. */
export function JobProgress({ count }: Readonly<{ count: JobProgressCount }>) {
  const t = useT();
  if (count.total === 0) {
    return (
      <Row gap={8}>
        <Icon name="bolt" size={14} thickness={2} color="accent" />
        <Text variant="meta" color="accentText">
          {t('jobs.runningNow')}
        </Text>
      </Row>
    );
  }
  return (
    <Row gap={12}>
      <Box flex>
        <Progress value={count.done / count.total} rounded />
      </Box>
      <Text variant="meta" color="textMuted" shrink={0} style={TABULAR}>
        {count.done}/{count.total}
      </Text>
    </Row>
  );
}
