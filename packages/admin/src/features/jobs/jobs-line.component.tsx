import type { JobInfo } from '@kromatv/client/jobs';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Chip, Icon, IconButton, Row, Switch, Text, useControlMetrics } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type JobActions, useJobsActions } from '#admin/features/jobs/jobs-actions.hook';
import { JobDetailPanel } from '#admin/features/jobs/jobs-detail.component';
import { dur, rel } from '#admin/features/jobs/jobs-format';
import { JobProgress } from '#admin/features/jobs/jobs-progress.component';
import { JobRunButton } from '#admin/features/jobs/jobs-run-button.component';
import {
  type JobProgressCount,
  progressOf,
  useJobWords,
  useScheduleWords,
} from '#admin/features/jobs/jobs-state';
import { JobStatus } from '#admin/features/jobs/jobs-status.component';

const LINE_PY = 16;

function ScheduleChip({ job, onEdit }: Readonly<{ job: JobInfo; onEdit?: () => void }>) {
  return (
    <Chip variant="surface" icon="calendar-clock" onPress={onEdit} disabled={!onEdit}>
      <Text variant="meta" color="textMuted">
        {useScheduleWords(job)}
      </Text>
      {job.customized ? <Text color="accent">•</Text> : null}
    </Chip>
  );
}

function NextRun({ job }: Readonly<{ job: JobInfo }>) {
  const t = useT();
  const locale = useLocale();
  if (!job.schedule || !job.enabled || !job.nextRunAt) {
    return null;
  }
  return (
    <Row gap={6}>
      <Icon name="clock" size={13} thickness={1.8} color="textMuted" />
      <Text variant="meta" color="textMuted">
        {t('jobs.next')} {rel(job.nextRunAt, locale)}
      </Text>
    </Row>
  );
}

function LastRun({ job }: Readonly<{ job: JobInfo }>) {
  const t = useT();
  const locale = useLocale();
  const last = job.lastRun;
  if (!last || job.running) {
    return null;
  }
  return (
    <Text variant="meta" color="textMuted">
      {t('jobs.last')} {rel(last.startedAt, locale)}
      {last.durationMs == null ? '' : ` · ${dur(last.durationMs)}`}
    </Text>
  );
}

interface HeadProps {
  job: JobInfo;
  actions: JobActions;
}

function JobSummary({ job, actions }: Readonly<HeadProps>) {
  const { name, description } = useJobWords(job.key);
  return (
    <Box grow={1} shrink={1} minW={0} gap={3}>
      <Row gap={10} shrink={1} minW={0}>
        <Text variant="label" shrink={1} accessibilityRole="header">
          {name}
        </Text>
        <JobStatus job={job} />
      </Row>
      <Text variant="meta" color="textDim">
        {description}
      </Text>
      <Row wrap gap={8} mt={8}>
        <ScheduleChip job={job} onEdit={actions.editSchedule} />
        <NextRun job={job} />
        <LastRun job={job} />
      </Row>
    </Box>
  );
}

interface HistoryToggleProps {
  open: boolean;
  onPress: () => void;
}

function HistoryToggle({ open, onPress }: Readonly<HistoryToggleProps>) {
  const t = useT();
  return (
    <IconButton
      variant="ghost"
      icon={open ? 'chevron-up' : 'chevron-down'}
      label={t('jobs.history')}
      onPress={onPress}
    />
  );
}

function JobSwitch({ job, actions }: Readonly<HeadProps>) {
  const { name } = useJobWords(job.key);
  return job.schedule ? (
    <Switch checked={job.enabled} onCheckedChange={actions.toggle} label={name} />
  ) : null;
}

function JobState({
  count,
  error,
}: Readonly<{ count: JobProgressCount | null; error: string | null }>) {
  const { px } = useControlMetrics();
  return (
    <>
      {count ? (
        <Box px={px} pb={LINE_PY}>
          <JobProgress count={count} />
        </Box>
      ) : null}
      {error ? (
        <Text variant="meta" color="danger" px={px} pb={LINE_PY}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

export interface JobProps {
  job: JobInfo;
  live?: JobProgressCount;
  reload: () => void;
}

/** One background job of a list, where there is room: its schedule, last and next run,
 *  live progress, and the controls an account that manages settings has over
 *  it. */
export function JobLine({ job, live, reload }: Readonly<JobProps>) {
  const metrics = useControlMetrics();
  const actions = useJobsActions(job, reload);
  const [open, setOpen] = useState(false);
  return (
    <Box>
      <Row between gap={16} px={metrics.px} py={LINE_PY}>
        <JobSummary job={job} actions={actions} />
        <Row shrink={0} gap={12}>
          <JobSwitch job={job} actions={actions} />
          <JobRunButton size="sm" job={job} actions={actions} />
          <HistoryToggle open={open} onPress={() => setOpen((was) => !was)} />
        </Row>
      </Row>
      <JobState count={progressOf(job, live)} error={actions.error} />
      {open ? <JobDetailPanel jobKey={job.key} /> : null}
    </Box>
  );
}
