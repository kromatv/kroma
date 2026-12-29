import type { JobKey, JobLog, JobRun, JobRunId } from '@kromatv/client/jobs';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Divider,
  ListRow,
  Row,
  ScrollArea,
  Text,
  styles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { dur } from '#admin/features/jobs/jobs-format';
import { useRelative } from '#admin/features/jobs/jobs-state';
import { Polled } from '#admin/shared/page/poll-status.component';

const PANE = 320;
const PHONE_RUNS = 5;
const RUNS_POLL_MS = 4000;
const LOGS_POLL_MS = 2500;
const LOG_TIME = { hour: '2-digit', minute: '2-digit' } as const;

const LOG_COLOR: Readonly<Record<string, ColorValue>> = { error: 'danger', warn: 'accent' };

const STATUS_COLOR: Readonly<Record<string, ColorValue>> = {
  success: 'success',
  failed: 'danger',
  running: 'accent',
};

function RunRow({
  run,
  active,
  onPress,
}: Readonly<{ run: JobRun; active: boolean; onPress: () => void }>) {
  const t = useT();
  const rel = useRelative();
  return (
    <ListRow.Root selected={active} chevron={false} onPress={onPress}>
      <ListRow.Leading>
        <Box w={8} h={8} shrink={0} radius="circle" bg={STATUS_COLOR[run.status] ?? 'glyph'} />
      </ListRow.Leading>
      <ListRow.Label>
        {t(`jobs.status.${run.status}`)} · {t(`jobs.trigger.${run.trigger}`)}
      </ListRow.Label>
      <ListRow.Hint>
        {rel(run.startedAt)}
        {run.durationMs == null ? '' : ` · ${dur(run.durationMs)}`}
      </ListRow.Hint>
    </ListRow.Root>
  );
}

function LogLine({ log }: Readonly<{ log: JobLog }>) {
  const format = useFormat();
  return (
    <Row align="flex-start" gap={10}>
      <Text variant="meta" font="mono" color="textDim" shrink={0}>
        {format.time(log.ts, LOG_TIME)}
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
    <ListRow.Group>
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

function RunLogs({ runId }: Readonly<{ runId: JobRunId }>) {
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'jobRunLogs', runId],
    () => client.jobs.runLogs(runId),
    LOGS_POLL_MS,
  );
  return (
    <Polled poll={poll} rows={3}>
      {({ logs }) => <Logs logs={logs} />}
    </Polled>
  );
}

function useRuns(jobKey: JobKey) {
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'job', jobKey], () => client.jobs.detail(jobKey), RUNS_POLL_MS);
  const [selected, setSelected] = useState<JobRunId | null>(null);
  return { poll, runId: selected ?? poll.data?.runs[0]?.id ?? null, select: setSelected };
}

const s = styles({
  panes: { '@md': { row: true } },
  runs: { w: '100%', shrink: 0, bg: 'surface1', '@md': { w: 270 } },
});

/** A job's recent runs and the log of the one picked, the newest by default. */
export function JobDetailPanel({ jobKey }: Readonly<{ jobKey: JobKey }>) {
  const { poll, runId, select } = useRuns(jobKey);
  return (
    <>
      <Divider />
      <Box style={s.panes}>
        <Box style={s.runs}>
          <ScrollArea maxH={PANE}>
            <Box p={10}>
              <Polled poll={poll} rows={3}>
                {({ runs }) => <Runs runs={runs} runId={runId} select={select} />}
              </Polled>
            </Box>
          </ScrollArea>
        </Box>
        <Box flex minW={0} bg="bg">
          <ScrollArea maxH={PANE}>
            <Box p={14} gap={2}>
              {runId ? <RunLogs runId={runId} /> : null}
              {poll.data?.runs.length === 0 ? <Logs logs={[]} /> : null}
            </Box>
          </ScrollArea>
        </Box>
      </Box>
    </>
  );
}

/** A job's last runs over the log of the one picked, on a phone, where the
 *  sheet around them is what scrolls. */
export function JobHistory({ jobKey }: Readonly<{ jobKey: JobKey }>) {
  const { poll, runId, select } = useRuns(jobKey);
  return (
    <Polled poll={poll} rows={3}>
      {({ runs }) => (
        <Box gap={12}>
          <Runs runs={runs.slice(0, PHONE_RUNS)} runId={runId} select={select} />
          {runId ? (
            <Box p={14} gap={2} radius="lg" bg="tint/4">
              <RunLogs runId={runId} />
            </Box>
          ) : null}
        </Box>
      )}
    </Polled>
  );
}
