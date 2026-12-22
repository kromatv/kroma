import { useT } from '@kromatv/module-sdk';
import { Box, Row, Surface, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { JudgedFile } from './judgement-schemas';
import type { QualityGoal } from './quality-target';
import { useGoalHeadline } from './use-goal-text.hook';

interface QualityGoalCardProps {
  goal: QualityGoal;
  files: readonly JudgedFile[];
  picker: ReactNode;
  action: ReactNode;
}

export function QualityGoalCard({ goal, files, picker, action }: Readonly<QualityGoalCardProps>) {
  const t = useT();
  const below = goal.kind === 'target' && files.some((file) => file.belowTarget);
  return (
    <Surface tone="plain" radius="xl" pad="md">
      <Row wrap gap={16} align="center" justify="space-between">
        <Box flex={1} minW={240} gap={4}>
          <Text variant="overline" color="textDim">
            {t('acq.goal.eyebrow')}
          </Text>
          <Goal goal={goal} />
        </Box>
        <Row wrap gap={10} align="center" w={{ base: '100%', md: 'auto' }}>
          {picker}
          {below ? <Box w={{ base: '100%', md: 'auto' }}>{action}</Box> : null}
        </Row>
      </Row>
    </Surface>
  );
}

function Goal({ goal }: Readonly<{ goal: QualityGoal }>) {
  const t = useT();
  const headline = useGoalHeadline();
  if (goal.kind === 'target') {
    return <Text variant="title">{headline(goal)}</Text>;
  }
  return (
    <>
      <Text variant="title">{t('acq.goal.keep')}</Text>
      <Text variant="meta" color="textMuted">
        {t('acq.goal.keepHint')}
      </Text>
    </>
  );
}
