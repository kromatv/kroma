import { useT } from '@kromatv/module-sdk';
import { Box, Progress, Row, Text } from '@kromatv/ui/kit';
import type { Traffic } from './api.gen';
import { useDay } from './use-day.hook';
import { useSize } from './use-size.hook';

export function PlusMeter({ traffic }: Readonly<{ traffic: Traffic }>) {
  const { used, included, resetsAt } = traffic;
  const t = useT();
  const day = useDay();
  const size = useSize();
  const label = t('admin.plusTraffic');
  return (
    <Box gap={8}>
      <Row between gap={16}>
        <Text variant="meta">{label}</Text>
        <Text variant="meta" color="textDim" shrink={0}>
          {included
            ? t('admin.plusUsedOf', { used: size(used), included: size(included) })
            : size(used)}
        </Text>
      </Row>
      {included ? (
        <Progress
          value={used / included}
          color={used > included ? 'danger' : 'accent'}
          label={label}
        />
      ) : null}
      <Text variant="meta" color="textDim">
        {t('admin.plusResets', { date: day(resetsAt) })}
      </Text>
    </Box>
  );
}
