import { Table } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Badge, Box, Row, Text } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import {
  type Answer,
  type Point,
  pointGraph,
  pointsMatching,
} from '#admin/features/modules/module-points';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

export function PointsList({
  modules,
  query,
}: Readonly<{ modules: AdminModule[] | null | undefined; query: string }>) {
  const t = useT();
  const points = useMemo(() => pointGraph(modules ?? []), [modules]);
  const shown = useMemo(() => pointsMatching(points, query), [points, query]);

  if (shown.length === 0) {
    return <EmptyNote icon="apps" title="admin.modulesPointsEmpty" />;
  }

  return (
    <Box gap={12}>
      <Text variant="meta" color="textDim">
        {t('admin.modulesPointsHint')}
      </Text>
      <Table.Root
        columns={[
          { flex: 1.4, min: 140 },
          { flex: 1, min: 140 },
        ]}
      >
        {shown.map((p) => (
          <PointRow key={p.name} point={p} />
        ))}
      </Table.Root>
    </Box>
  );
}

function PointRow({ point }: Readonly<{ point: Point }>) {
  const t = useT();
  const callers = point.callers.map(callerLabel).join(', ');
  return (
    <Table.Row>
      <Table.Cell>
        <Box minW={0} gap={4}>
          <Row wrap gap={8} align="center">
            <Text variant="label">{point.name}</Text>
            {point.unanswered && <Badge tone="danger">{t('admin.modulesPointUnanswered')}</Badge>}
          </Row>
          <Text variant="meta" color="textDim">
            {`${t('admin.modulesPointCalledBy')}: ${callers || t('admin.modulesPointNobody')}`}
          </Text>
        </Box>
      </Table.Cell>
      <Table.Cell>
        <Answers answers={point.answers} />
      </Table.Cell>
    </Table.Row>
  );
}

function callerLabel({ name, instance }: { name: string; instance?: string }): string {
  return instance ? `${name} (${instance})` : name;
}

function Answers({ answers }: Readonly<{ answers: readonly Answer[] }>) {
  const t = useT();
  return (
    <Row wrap gap={6} align="center" justify="flex-end">
      {answers.length === 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.modulesPointNoAnswer')}
        </Text>
      ) : null}
      {answers.map((a) => (
        <Badge key={`${a.moduleId}:${a.instance ?? ''}`} tone={a.live ? 'success' : 'neutral'}>
          {a.instance ? `${a.name} · ${a.instance}` : a.name}
        </Badge>
      ))}
    </Row>
  );
}
