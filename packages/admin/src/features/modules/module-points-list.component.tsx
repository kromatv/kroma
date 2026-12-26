import { moduleWords } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { Table } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { Badge, Box, Row, Text } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { SERVER_POINTS } from '#admin/features/modules/module-features';
import { type Answer, type Point, pointGraph } from '#admin/features/modules/module-points';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const COLUMNS = [
  { flex: 1.4, min: 140 },
  { flex: 1, min: 140 },
];

const SERVER = 'KROMA';

/** Every point the installed modules define, answer or call, by the name their
 *  manifests give it, for who writes a module. */
export function PointsList({ modules }: Readonly<{ modules: readonly AdminModule[] }>) {
  const t = useT();
  const locale = useLocale();
  const shown = pointGraph(modules.map((m) => ({ ...m, name: moduleWords(m, locale).name })));
  if (shown.length === 0) {
    return <EmptyNote icon="apps" title="admin.modulesPointsEmpty" />;
  }
  return (
    <Box gap={12}>
      <Text variant="meta" color="textDim">
        {t('admin.modulesPointsHint')}
      </Text>
      <Table.Root columns={COLUMNS}>
        {shown.map((p) => (
          <PointRow key={p.name} point={p} />
        ))}
      </Table.Root>
    </Box>
  );
}

function callersOf(point: Point, t: Translate): string {
  const server = SERVER_POINTS.has(point.name) ? [SERVER] : [];
  const callers = [...server, ...point.callers.map(callerLabel)].join(', ');
  return `${t('admin.modulesPointCalledBy')}: ${callers || t('admin.modulesPointNobody')}`;
}

function PointRow({ point }: Readonly<{ point: Point }>) {
  const t = useT();
  return (
    <Table.Row>
      <Table.Cell>
        <Box minW={0} gap={4}>
          <Row wrap gap={8} align="center">
            <Text variant="label">{point.name}</Text>
            {point.unanswered && <Badge tone="danger">{t('admin.modulesPointUnanswered')}</Badge>}
          </Row>
          <Text variant="meta" color="textDim">
            {callersOf(point, t)}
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
