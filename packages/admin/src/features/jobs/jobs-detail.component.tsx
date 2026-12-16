import type { JobKey, JobLog, JobRun, JobRunId } from '@kromatv/client/jobs';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { Box, type ColorValue, Divider, ListRow, Row, ScrollArea, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { clock, dur, rel } from '#admin/features/jobs/jobs-format';

const PANE = 320;
const NO_LOGS: { logs: JobLog[] } = { logs: [] };

const LOG_COLOR: Readonly<Record<string, ColorValue>> = { error: 'danger', warn: 'accent' };

const STATUS_COLOR: Readonly<Record<string, ColorValue>> = {
  success: 'success',
  failed: 'danger',
  running: 'accent',
};

function useRunLogs(runId: JobRunId | null): readonly JobLog[] {
  const { client } = useAdminHost();
  const { data } = usePoll(
    ['admin', 'jobRunLogs', runId ?? 'none'],
    () => (runId ? client.jobs.runLogs(runId) : Promise.resolve(NO_LOGS)),
    2500,
  );
  return data?.logs ?? [];
}

function useRuns(jobKey: JobKey) {
  const { client } = useAdminHost();
  const { data } = usePoll(['admin', 'job', jobKey], () => client.jobs.detail(jobKey), 4000);
  const runs = data?.runs ?? [];
  const [selected, setSelected] = useState<JobRunId | null>(null);
  const runId = selected ?? runs[0]?.id ?? null;
  return { runs, runId, select: setSelected, logs: useRunLogs(runId) };
}

function RunRow({
  run,
  active,
  onPress,
}: Readonly<{ run: JobRun; active: boolean; onPress: () => void }>) {
  const t = useT();
  const locale = useLocale();
  return (
    <ListRow.Root size="sm" selected={active} chevron={false} onPress={onPress}>
      <ListRow.Leading>
        <Box w={8} h={8} shrink={0} radius="circle" bg={STATUS_COLOR[run.status] ?? 'glyph'} />
      </ListRow.Leading>
      <ListRow.Label>
        {t(`jobs.status.${run.status}`)} · {t(`jobs.trigger.${run.trigger}`)}
      </ListRow.Label>
      <ListRow.Hint>
        {rel(run.startedAt, locale)}
        {run.durationMs == null ? '' : ` · ${dur(run.durationMs)}`}
      </ListRow.Hint>
    </ListRow.Root>
  );
}

function LogLine({ log }: Readonly<{ log: JobLog }>) {
  const locale = useLocale();
  return (
    <Row align="flex-start" gap={10}>
      <Text variant="meta" font="mono" color="textDim" shrink={0}>
        {clock(log.ts, locale)}
      </Text>
      <Text variant="meta" font="mono" color={LOG_COLOR[log.level] ?? 'glyph'} flex={1}>
        {log.message}
      </Text>
    </Row>
  );
}

function Runs({
  runs,
  runId,
  select,
}: Readonly<{ runs: readonly JobRun[]; runId: JobRunId | null; select: (id: JobRunId) => void }>) {
  const t = useT();
  if (runs.length === 0) {
    return (
      <Text variant="meta" color="textDim" textAlign="center" px={8} py={24}>
        {t('jobs.noRuns')}
      </Text>
    );
  }
  return (
    <ListRow.Group size="sm">
      {runs.map((run) => (
        <RunRow key={run.id} run={run} active={run.id === runId} onPress={() => select(run.id)} />
      ))}
    </ListRow.Group>
  );
}

function Logs({ logs }: Readonly<{ logs: readonly JobLog[] }>) {
  const t = useT();
  return logs.length > 0 ? (
    logs.map((log) => <LogLine key={`${log.ts}-${log.message}`} log={log} />)
  ) : (
    <Text variant="meta" color="textDim">
      {t('jobs.noLogs')}
    </Text>
  );
}

/** A job's recent runs and the log of the one picked, the newest by default. */
export function JobDetailPanel({ jobKey }: Readonly<{ jobKey: JobKey }>) {
  const { runs, runId, select, logs } = useRuns(jobKey);
  return (
    <>
      <Divider />
      <Box row={{ base: false, md: true }}>
        <Box w={{ base: '100%', md: 270 }} shrink={0} bg="surface1">
          <ScrollArea maxH={PANE}>
            <Box p={10}>
              <Runs runs={runs} runId={runId} select={select} />
            </Box>
          </ScrollArea>
        </Box>
        <Box flex minW={0} bg="bg">
          <ScrollArea maxH={PANE}>
            <Box p={14} gap={2}>
              <Logs logs={logs} />
            </Box>
          </ScrollArea>
        </Box>
      </Box>
    </>
  );
}
